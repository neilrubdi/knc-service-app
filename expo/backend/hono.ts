import { trpcServer } from "@hono/trpc-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import Stripe from "stripe";

import { appRouter } from "./trpc/app-router";
import { createContext } from "./trpc/create-context";
import { db, initDatabase } from "./db";
import { quotes, payments, invoices, notifications, users, auditLogs, jobs } from "./db/schema";
import { eq } from "drizzle-orm";

const app = new Hono();

app.use("*", cors());

app.use("*", secureHeaders({
  xFrameOptions: "DENY",
  xContentTypeOptions: "nosniff",
  referrerPolicy: "strict-origin-when-cross-origin",
  crossOriginOpenerPolicy: "unsafe-none",
  crossOriginResourcePolicy: "cross-origin",
}));

// NOTE: Rork's deploy host mounts this Hono app at `/api`, so external
// requests to `/api/foo` arrive here as `/foo`. Routes below are defined
// WITHOUT the `/api/` prefix. The Expo Router catch-all in
// `app/api/[...path]+api.ts` strips `/api` before forwarding so the local
// dev path also matches.
app.use(
  "/trpc/*",
  trpcServer({
    endpoint: "/trpc",
    router: appRouter,
    createContext,
  }),
);

app.get("/", (c) => {
  return c.json({ status: "ok", message: "KNC Solutions API is running" });
});

app.get("/health", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    security: {
      passwordHashing: "PBKDF2-SHA512 (100k iterations)",
      dataEncryption: "TLS 1.2+ in transit, AES-256 at rest (DB provider)",
      rateLimiting: "disabled",
      secureHeaders: "enabled",
      compliance: ["ISO 27001", "SOC 2", "PCI DSS"],
    },
  });
});

// --------------------------------------------------------------------------
// DEPRECATED — Stripe REST endpoints. Payments now go through the Lovable
// Supabase Edge Function (neon-proxy). These local /stripe/* routes are kept
// only for backward compatibility and will be removed in a future update.
// DO NOT call these from the app — use the Lovable gateway instead.
// --------------------------------------------------------------------------

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured");
  return new Stripe(key, { apiVersion: "2025-03-31.basil" as any });
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

app.post("/stripe/create-checkout-session", async (c) => {
  try {
    const body = await c.req.json();

    if (!process.env.STRIPE_SECRET_KEY) {
      console.error("[Stripe REST] STRIPE_SECRET_KEY missing");
      return c.json({ error: "Payments are not configured. Please contact support." }, 500);
    }
    const stripe = getStripe();

    const amountRaw = body.amount ?? "0";
    const amountPence = Math.round(parseFloat(amountRaw) * 100);
    if (!Number.isFinite(amountPence) || amountPence < 30) {
      return c.json({ error: "Amount must be at least £0.30" }, 400);
    }

    if (!body.success_url || !body.cancel_url) {
      return c.json({ error: "Missing success_url or cancel_url" }, 400);
    }

    // Deprecated: payments now route through Lovable gateway

    const paymentType: string = body.payment_type ?? body.paymentType ?? "full";
    const lineItemDescription =
      paymentType === "deposit"
        ? "Deposit payment"
        : paymentType === "remaining"
          ? "Remaining balance payment"
          : "Full payment";

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      line_items: [
        {
          price_data: {
            currency: "gbp",
            product_data: {
              name: body.job_id
                ? `KNC Job ${body.job_id} — ${lineItemDescription}`
                : `KNC Payment — ${lineItemDescription}`,
            },
            unit_amount: amountPence,
          },
          quantity: 1,
        },
      ],
      metadata: {
        customerId: body.customer_id ?? "",
        customerName: body.customer_name ?? "",
        quoteId: body.quote_id ?? "",
        jobId: body.job_id ?? "",
        invoiceId: body.invoice_id ?? "",
        paymentType,
        method: body.method ?? "credit_card",
      },
      success_url: body.success_url,
      cancel_url: body.cancel_url,
    });

    // Deprecated: payments now route through Lovable gateway

    return c.json({ data: { session_id: session.id, url: session.url } });
  } catch (err: any) {
    console.error("[Stripe REST] create-checkout-session error", err?.message, err?.type, err?.code);
    const msg = err?.message || "Failed to create checkout session";
    return c.json({ error: msg }, 500);
  }
});

app.post("/stripe/verify-checkout-session", async (c) => {
  const body = await c.req.json();
  const stripe = getStripe();

  const sessionId = body.session_id ?? body.sessionId ?? "";
  if (!sessionId) {
    return c.json({ error: "session_id is required" }, 400);
  }

  // Deprecated: verification now handled by Lovable gateway

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status !== "paid") {
    // Session not paid — normal flow
    return c.json({ data: { paid: false, status: session.payment_status } });
  }

  // Idempotency: check if already recorded
  await initDatabase();
  const existing = await db
    .select()
    .from(payments)
    .where(eq(payments.stripeSessionId, sessionId))
    .limit(1);

  if (existing.length > 0) {
    return c.json({
      data: {
        paid: true,
        alreadyRecorded: true,
        payment: {
          id: existing[0].id,
          amount: existing[0].amount,
          method: existing[0].method,
          status: existing[0].status,
          paymentType: existing[0].paymentType,
          createdAt: existing[0].createdAt.toISOString(),
        },
      },
    });
  }

  const metadata = (session.metadata ?? {}) as Record<string, string>;
  const quoteId = metadata.quoteId ?? "";
  const jobId = metadata.jobId ?? "";
  const invoiceId = metadata.invoiceId ?? "";
  const customerId = body.customer_id ?? metadata.customerId ?? "";
  const customerName = metadata.customerName ?? "Customer";
  const paymentType = (metadata.paymentType as string) ?? "full";
  const method = metadata.method ?? "credit_card";
  const amountRaw = session.amount_total ? (session.amount_total / 100).toFixed(2) : "0.00";

  // Create invoice if none
  let actualInvoiceId = invoiceId;
  if (!actualInvoiceId) {
    actualInvoiceId = generateId("inv");
    await db.insert(invoices).values({
      id: actualInvoiceId,
      jobId,
      quoteId,
      customerName,
      amount: amountRaw,
      status: "paid",
      description: `${paymentType === "deposit" ? "Deposit" : paymentType === "remaining" ? "Remaining" : "Full"} payment via Stripe`,
    });
  }

  const paymentId = generateId("pay");
  const [created] = await db
    .insert(payments)
    .values({
      id: paymentId,
      invoiceId: actualInvoiceId,
      jobId: jobId || null,
      quoteId: quoteId || null,
      customerId,
      customerName,
      amount: amountRaw,
      method,
      paymentType,
      status: "completed",
      stripeSessionId: sessionId,
      notes: `${paymentType} payment via Stripe Checkout (${method})`,
    })
    .returning();

  // Update quote status if fully paid
  if (quoteId) {
    try {
      const allPayments = await db
        .select()
        .from(payments)
        .where(eq(payments.quoteId, quoteId));

      const totalPaid = allPayments.reduce((sum, p) => {
        if (p.status === "completed") return sum + parseFloat(p.amount);
        return sum;
      }, 0);

      const [quote] = await db
        .select()
        .from(quotes)
        .where(eq(quotes.id, quoteId))
        .limit(1);

      if (quote) {
        const totalAmount = parseFloat(quote.amount);
        if (totalPaid >= totalAmount) {
          await db
            .update(quotes)
            .set({ status: "approved", updatedAt: new Date() })
            .where(eq(quotes.id, quoteId));
        }
      }
    } catch (err: any) {
      console.error("[Stripe REST] Failed to update quote status:", err?.message);
    }
  }

  // Notify admins
  try {
    const admins = await db
      .select()
      .from(users)
      .where(eq(users.role, "admin"));
    for (const admin of admins) {
      await db.insert(notifications).values({
        id: generateId("notif"),
        userId: admin.id,
        title: "Payment Received",
        message: `${customerName} paid £${amountRaw} via Stripe${jobId ? " for job " + jobId : ""}.`,
        type: "finance",
        relatedId: jobId || quoteId,
        relatedType: jobId ? "job" : "quote",
      });
    }
  } catch (err: any) {
    console.error("[Stripe REST] Failed to notify admins:", err?.message);
  }

  // Audit log
  try {
    await db.insert(auditLogs).values({
      id: generateId("audit"),
      actorUserId: customerId,
      targetType: "payment",
      targetId: paymentId,
      actionType: "customer_stripe_payment",
      oldValue: null as any,
      newValue: {
        sessionId,
        amount: amountRaw,
        method,
        paymentType,
      } as any,
    });
  } catch (err: any) {
    console.error("[Stripe REST] Failed to create audit log:", err?.message);
  }

  // Payment recorded successfully

  return c.json({
    data: {
      paid: true,
      payment: {
        id: created.id,
        amount: created.amount,
        method: created.method,
        status: created.status,
        paymentType: created.paymentType,
        createdAt: created.createdAt.toISOString(),
      },
    },
  });
});

// --------------------------------------------------------------------------
// Admin create job — REST endpoint. The Lovable backend's /admin-create-job
// requires a real customer_id; this local endpoint auto-generates one so
// admins can create jobs for any walk-in/guest customer.
// --------------------------------------------------------------------------

async function generateJobId(): Promise<string> {
  try {
    const allJobs = await db.select({ id: jobs.id }).from(jobs);
    const kncNumbers = allJobs
      .map((j) => j.id)
      .filter((id) => id.startsWith("KNC"))
      .map((id) => parseInt(id.replace("KNC", ""), 10))
      .filter((n) => !isNaN(n));
    const nextNum = kncNumbers.length > 0 ? Math.max(...kncNumbers) + 1 : 1;
    return `KNC${String(nextNum).padStart(3, "0")}`;
  } catch (err: any) {
    console.error("[Jobs REST] Failed to generate KNC ID, using fallback:", err?.message);
    return `KNC${Date.now().toString().slice(-6)}`;
  }
}

app.post("/jobs/admin-create", async (c) => {
  try {
    const body = await c.req.json();
    await initDatabase();

    const id = await generateJobId();
    const customerId = body.customer_id || `cust_${Date.now().toString(36)}`;

    console.log("[Jobs REST] Creating job:", id);

    const now = new Date();
    const deadline = new Date(now.getTime() + 40 * 60 * 1000);

    const [created] = await db
      .insert(jobs)
      .values({
        id,
        customerId,
        customerName: body.customer_name ?? "Guest",
        customerEmail: body.customer_email ?? null,
        customerPhone: body.customer_phone ?? null,
        service: body.service ?? "",
        description: body.description ?? "",
        status: body.status ?? "pending",
        date: body.scheduled_date ?? "",
        time: body.scheduled_time ?? "",
        address: body.address ?? "",
        workerId: body.worker_id ?? "",
        workerName: body.worker_name ?? "",
        priority: body.priority ?? "normal",
        estimatedDuration: body.estimated_duration ?? null,
        quotedPrice: body.quoted_price ?? null,
        propertyType: body.property_type ?? null,
        propertyName: body.property_name ?? null,
        accessNotes: body.access_notes ?? null,
        workInstructions: body.work_instructions
          ? JSON.parse(JSON.stringify(body.work_instructions))
          : null,
        notes: body.notes ?? null,
        evidence: null,
        completionNotes: null,
        jobImages: body.job_images ? JSON.parse(JSON.stringify(body.job_images)) : null,
        assignedAt: now,
        acceptanceDeadline: deadline,
        lastReminderAt: now,
        reminderCount: 0,
      })
      .returning();

    console.log("[Jobs REST] Job created:", created.id);

    // Notify worker
    if (body.worker_id) {
      try {
        await db.insert(notifications).values({
          id: generateId("notif"),
          userId: body.worker_id,
          title: "New Job Assigned - Accept Within 40 Minutes",
          message: `You have been assigned a new ${body.priority === "emergency" ? "EMERGENCY " : ""}job: ${body.service} at ${body.address} on ${body.scheduled_date} at ${body.scheduled_time}.`,
          type: "job",
          relatedId: id,
          relatedType: "job",
        });
      } catch (err: any) {
        console.error("[Jobs REST] Failed to notify worker:", err?.message);
      }
    }

    return c.json({
      data: {
        id: created.id,
        customerId: created.customerId,
        customerName: created.customerName,
        service: created.service,
        status: created.status,
        date: created.date,
        time: created.time,
        workerId: created.workerId,
        workerName: created.workerName,
        createdAt: created.createdAt.toISOString(),
      },
    });
  } catch (err: any) {
    console.error("[Jobs REST] admin-create failed:", err?.message);
    return c.json({ error: err?.message ?? "Failed to create job" }, 500);
  }
});

export default app;
