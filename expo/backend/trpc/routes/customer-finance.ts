import * as z from "zod";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase } from "../../db";
import { quotes, payments, invoices, auditLogs, notifications, users } from "../../db/schema";
import { eq, desc, and, or } from "drizzle-orm";
import Stripe from "stripe";

function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Stripe is not configured" });
  return new Stripe(key, { apiVersion: "2025-03-31.basil" as any });
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

function sanitizeAmount(value: string): string | null {
  const cleaned = value.replace(/[£$€,\s]/g, '').trim();
  const num = parseFloat(cleaned);
  if (isNaN(num) || !isFinite(num) || num < 0) return null;
  return num.toFixed(2);
}

export const customerFinanceRouter = createTRPCRouter({
  getCustomerQuotes: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
        customerName: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] Fetching quotes for customer:", input.customerId);

      const results = await db
        .select()
        .from(quotes)
        .where(
          or(
            eq(quotes.customerId, input.customerId),
            input.customerName ? eq(quotes.customerName, input.customerName) : undefined
          )
        )
        .orderBy(desc(quotes.createdAt));

      console.log("[CustomerFinance] Found", results.length, "quotes for customer");

      return results.map((q) => ({
        id: q.id,
        jobId: q.jobId,
        customerName: q.customerName,
        amount: q.amount,
        depositPercent: q.depositPercent ?? "30",
        depositAmount: q.depositAmount ?? String((parseFloat(q.amount) * parseFloat(q.depositPercent ?? "30")) / 100),
        status: q.status,
        description: q.description,
        sentToCustomer: q.sentToCustomer === "true",
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString(),
      }));
    }),

  getQuoteForJob: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] Fetching quote for job:", input.jobId);

      const results = await db
        .select()
        .from(quotes)
        .where(
          eq(quotes.jobId, input.jobId)
        )
        .orderBy(desc(quotes.createdAt))
        .limit(1);

      if (results.length === 0) {
        console.log("[CustomerFinance] No quote found for job:", input.jobId);
        return null;
      }

      const q = results[0];
      const depositPct = parseFloat(q.depositPercent ?? "30");
      const totalAmount = parseFloat(q.amount);
      const depositAmt = q.depositAmount ? parseFloat(q.depositAmount) : (totalAmount * depositPct) / 100;

      const existingPayments = await db
        .select()
        .from(payments)
        .where(eq(payments.quoteId, q.id));

      const totalPaid = existingPayments.reduce((sum, p) => {
        if (p.status === "completed") {
          return sum + parseFloat(p.amount);
        }
        return sum;
      }, 0);

      const depositPaid = totalPaid >= depositAmt;
      const fullyPaid = totalPaid >= totalAmount;

      console.log("[CustomerFinance] Quote found:", q.id, "totalPaid:", totalPaid, "depositPaid:", depositPaid);

      return {
        id: q.id,
        jobId: q.jobId,
        customerName: q.customerName,
        amount: q.amount,
        depositPercent: String(depositPct),
        depositAmount: String(depositAmt.toFixed(2)),
        status: q.status,
        description: q.description,
        totalPaid: String(totalPaid.toFixed(2)),
        depositPaid,
        fullyPaid,
        payments: existingPayments.map((p) => ({
          id: p.id,
          amount: p.amount,
          method: p.method,
          status: p.status,
          paymentType: p.paymentType ?? "full",
          cardLast4: p.cardLast4,
          createdAt: p.createdAt.toISOString(),
        })),
        createdAt: q.createdAt.toISOString(),
      };
    }),

  acceptQuote: publicProcedure
    .input(
      z.object({
        quoteId: z.string(),
        customerId: z.string(),
        customerName: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] Accepting quote:", input.quoteId);

      const [quote] = await db
        .select()
        .from(quotes)
        .where(eq(quotes.id, input.quoteId))
        .limit(1);

      if (!quote) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });
      }

      if (quote.status !== "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quote has already been " + quote.status });
      }

      await db
        .update(quotes)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(eq(quotes.id, input.quoteId));

      const admins = await db
        .select()
        .from(users)
        .where(eq(users.role, "admin"));

      for (const admin of admins) {
        try {
          await db.insert(notifications).values({
            id: generateId("notif"),
            userId: admin.id,
            title: "Quote Accepted",
            message: `${input.customerName} has accepted the quote of £${parseFloat(quote.amount).toFixed(2)} for job ${quote.jobId}.`,
            type: "finance",
            relatedId: quote.jobId,
            relatedType: "job",
          });
        } catch (err: any) {
          console.error("[CustomerFinance] Failed to notify admin:", err?.message);
        }
      }

      await db.insert(auditLogs).values({
        id: generateId("audit"),
        actorUserId: input.customerId,
        targetType: "quote",
        targetId: input.quoteId,
        actionType: "customer_accept_quote",
        oldValue: JSON.parse(JSON.stringify({ status: "pending" })),
        newValue: JSON.parse(JSON.stringify({ status: "accepted" })),
      });

      console.log("[CustomerFinance] Quote accepted:", input.quoteId);

      return { success: true };
    }),

  declineQuote: publicProcedure
    .input(
      z.object({
        quoteId: z.string(),
        customerId: z.string(),
        customerName: z.string(),
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] Declining quote:", input.quoteId);

      const [quote] = await db
        .select()
        .from(quotes)
        .where(eq(quotes.id, input.quoteId))
        .limit(1);

      if (!quote) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });
      }

      if (quote.status !== "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Quote has already been " + quote.status });
      }

      await db
        .update(quotes)
        .set({ status: "rejected", updatedAt: new Date() })
        .where(eq(quotes.id, input.quoteId));

      const admins = await db
        .select()
        .from(users)
        .where(eq(users.role, "admin"));

      for (const admin of admins) {
        try {
          await db.insert(notifications).values({
            id: generateId("notif"),
            userId: admin.id,
            title: "Quote Declined",
            message: `${input.customerName} has declined the quote of £${parseFloat(quote.amount).toFixed(2)} for job ${quote.jobId}.${input.reason ? " Reason: " + input.reason : ""}`,
            type: "finance",
            relatedId: quote.jobId,
            relatedType: "job",
          });
        } catch (err: any) {
          console.error("[CustomerFinance] Failed to notify admin:", err?.message);
        }
      }

      await db.insert(auditLogs).values({
        id: generateId("audit"),
        actorUserId: input.customerId,
        targetType: "quote",
        targetId: input.quoteId,
        actionType: "customer_decline_quote",
        oldValue: JSON.parse(JSON.stringify({ status: "pending" })),
        newValue: JSON.parse(JSON.stringify({ status: "rejected", reason: input.reason })),
      });

      console.log("[CustomerFinance] Quote declined:", input.quoteId);

      return { success: true };
    }),

  makePayment: publicProcedure
    .input(
      z.object({
        quoteId: z.string(),
        jobId: z.string(),
        customerId: z.string(),
        customerName: z.string(),
        amount: z.string(),
        method: z.enum(["credit_card", "debit_card", "paypal", "apple_pay", "google_pay", "bank_transfer"]),
        paymentType: z.enum(["deposit", "full", "remaining"]),
        cardLast4: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] Processing payment:", input.method, "amount:", input.amount, "type:", input.paymentType);

      const [quote] = await db
        .select()
        .from(quotes)
        .where(eq(quotes.id, input.quoteId))
        .limit(1);

      if (!quote) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });
      }

      if (quote.status === "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Please accept the quote before making a payment." });
      }

      if (quote.status === "rejected") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This quote has been declined. Payment cannot be processed." });
      }

      const paymentId = generateId("pay");
      const invoiceId = generateId("inv");

      await db.insert(invoices).values({
        id: invoiceId,
        jobId: input.jobId,
        quoteId: input.quoteId,
        customerName: input.customerName,
        amount: input.amount,
        status: "paid",
        description: `${input.paymentType === "deposit" ? "Deposit" : input.paymentType === "remaining" ? "Remaining balance" : "Full"} payment for quote ${input.quoteId}`,
      });

      const [created] = await db
        .insert(payments)
        .values({
          id: paymentId,
          invoiceId,
          jobId: input.jobId,
          quoteId: input.quoteId,
          customerId: input.customerId,
          customerName: input.customerName,
          amount: input.amount,
          method: input.method,
          paymentType: input.paymentType,
          status: "completed",
          cardLast4: input.cardLast4 ?? null,
          notes: `${input.paymentType} payment via ${input.method.replace("_", " ")}`,
        })
        .returning();

      const allPayments = await db
        .select()
        .from(payments)
        .where(eq(payments.quoteId, input.quoteId));

      const totalPaid = allPayments.reduce((sum, p) => {
        if (p.status === "completed") return sum + parseFloat(p.amount);
        return sum;
      }, 0);

      const totalAmount = parseFloat(quote.amount);
      if (totalPaid >= totalAmount) {
        await db
          .update(quotes)
          .set({ status: "approved", updatedAt: new Date() })
          .where(eq(quotes.id, input.quoteId));
        console.log("[CustomerFinance] Quote fully paid, status updated to approved");
      }

      await db.insert(auditLogs).values({
        id: generateId("audit"),
        actorUserId: input.customerId,
        targetType: "payment",
        targetId: paymentId,
        actionType: "customer_payment",
        oldValue: null,
        newValue: JSON.parse(JSON.stringify({
          quoteId: input.quoteId,
          amount: input.amount,
          method: input.method,
          paymentType: input.paymentType,
        })),
      });

      console.log("[CustomerFinance] Payment created:", paymentId);

      return {
        id: created.id,
        amount: created.amount,
        method: created.method,
        status: created.status,
        paymentType: created.paymentType,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  ensureQuoteForJob: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        customerId: z.string(),
        customerName: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      console.log("[CustomerFinance] ensureQuoteForJob called for job:", input.jobId);

      const existingQuotes = await db
        .select()
        .from(quotes)
        .where(eq(quotes.jobId, input.jobId))
        .limit(1);

      if (existingQuotes.length > 0) {
        console.log("[CustomerFinance] Quote already exists for job:", input.jobId);
        return { created: false, quoteId: existingQuotes[0].id };
      }

      const { jobs } = await import("../../db/schema");
      const [job] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      if (!job) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Job not found" });
      }

      const rawPrice = job.quotedPrice?.trim();
      if (!rawPrice) {
        console.log("[CustomerFinance] No quotedPrice on job:", input.jobId, "raw value:", JSON.stringify(job.quotedPrice));
        return { created: false, quoteId: null };
      }

      const amount = sanitizeAmount(rawPrice);
      if (!amount) {
        console.log("[CustomerFinance] Invalid quotedPrice on job:", input.jobId, "raw value:", JSON.stringify(rawPrice));
        return { created: false, quoteId: null };
      }

      const quoteId = generateId("quote");
      const depositPct = "30.00";
      const depositAmt = (parseFloat(amount) * 30 / 100).toFixed(2);

      try {
        await db.insert(quotes).values({
          id: quoteId,
          jobId: input.jobId,
          customerId: input.customerId,
          customerName: input.customerName,
          amount,
          depositPercent: depositPct,
          depositAmount: depositAmt,
          status: "pending",
          description: `Quote for ${job.service}`,
          sentToCustomer: "true",
        });

        console.log("[CustomerFinance] Auto-created missing quote:", quoteId, "for job:", input.jobId, "amount:", amount);
        return { created: true, quoteId };
      } catch (insertErr: any) {
        console.error("[CustomerFinance] Failed to insert quote:", insertErr?.message, "values:", JSON.stringify({ quoteId, jobId: input.jobId, amount, depositPct, depositAmt }));
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to create quote: " + (insertErr?.message ?? "unknown error") });
      }
    }),

  createCheckoutSession: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
        customerName: z.string().optional(),
        invoiceId: z.string().optional(),
        quoteId: z.string().optional(),
        jobId: z.string().optional(),
        amount: z.string(),
        paymentType: z.enum(["deposit", "full", "remaining"]),
        method: z.enum(["credit_card", "debit_card", "paypal", "apple_pay", "google_pay", "bank_transfer"]),
        successUrl: z.string(),
        cancelUrl: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const stripe = getStripe();

      const amountPence = Math.round(parseFloat(input.amount) * 100);
      if (amountPence < 30) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Amount must be at least £0.30" });
      }

      console.log("[CustomerFinance] Creating Stripe checkout session for", input.amount, "GBP");

      const lineItemDescription =
        input.paymentType === "deposit"
          ? `Deposit payment`
          : input.paymentType === "remaining"
            ? `Remaining balance payment`
            : `Full payment`;

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        mode: "payment",
        line_items: [
          {
            price_data: {
              currency: "gbp",
              product_data: {
                name: input.jobId
                  ? `KNC Job ${input.jobId} — ${lineItemDescription}`
                  : `KNC Payment — ${lineItemDescription}`,
              },
              unit_amount: amountPence,
            },
            quantity: 1,
          },
        ],
        metadata: {
          customerId: input.customerId,
          customerName: input.customerName ?? "",
          quoteId: input.quoteId ?? "",
          jobId: input.jobId ?? "",
          invoiceId: input.invoiceId ?? "",
          paymentType: input.paymentType,
          method: input.method,
        },
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        ...(input.customerName ? { customer_email: undefined } : {}),
      });

      console.log("[CustomerFinance] Stripe session created:", session.id);

      return {
        session_id: session.id,
        url: session.url,
      };
    }),

  verifyCheckoutSession: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
        sessionId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const stripe = getStripe();

      console.log("[CustomerFinance] Verifying Stripe session:", input.sessionId);

      const session = await stripe.checkout.sessions.retrieve(input.sessionId);

      if (session.payment_status !== "paid") {
        console.log("[CustomerFinance] Session not paid:", session.payment_status);
        return { paid: false, status: session.payment_status };
      }

      // Idempotency: check if we already recorded this payment
      const existing = await db
        .select()
        .from(payments)
        .where(eq(payments.stripeSessionId, input.sessionId))
        .limit(1);

      if (existing.length > 0) {
        console.log("[CustomerFinance] Payment already recorded for session:", input.sessionId);
        return {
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
        };
      }

      const metadata = session.metadata ?? {};
      const quoteId = (metadata.quoteId as string) ?? "";
      const jobId = (metadata.jobId as string) ?? "";
      const invoiceId = (metadata.invoiceId as string) ?? "";
      const customerName = (metadata.customerName as string) ?? "Customer";
      const paymentType = (metadata.paymentType as "deposit" | "full" | "remaining") ?? "full";
      const method = (metadata.method as string) ?? "credit_card";
      const amountRaw = session.amount_total ? (session.amount_total / 100).toFixed(2) : "0.00";

      // Create invoice if none provided
      let actualInvoiceId = invoiceId;
      if (!actualInvoiceId) {
        actualInvoiceId = generateId("inv");
        await db.insert(invoices).values({
          id: actualInvoiceId,
          jobId: jobId,
          quoteId: quoteId,
          customerName: customerName,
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
          customerId: input.customerId,
          customerName: customerName,
          amount: amountRaw,
          method: method,
          paymentType: paymentType,
          status: "completed",
          stripeSessionId: input.sessionId,
          notes: `${paymentType} payment via Stripe Checkout (${method})`,
        })
        .returning();

      // Update quote status if fully paid
      if (quoteId) {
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
            console.log("[CustomerFinance] Quote fully paid via Stripe, status -> approved");
          }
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
        console.error("[CustomerFinance] Failed to notify admins:", err?.message);
      }

      // Audit log
      await db.insert(auditLogs).values({
        id: generateId("audit"),
        actorUserId: input.customerId,
        targetType: "payment",
        targetId: paymentId,
        actionType: "customer_stripe_payment",
        oldValue: null,
        newValue: {
          sessionId: input.sessionId,
          amount: amountRaw,
          method,
          paymentType,
        },
      });

      console.log("[CustomerFinance] Stripe payment recorded:", paymentId);

      return {
        paid: true,
        payment: {
          id: created.id,
          amount: created.amount,
          method: created.method,
          status: created.status,
          paymentType: created.paymentType,
          createdAt: created.createdAt.toISOString(),
        },
      };
    }),

  getCustomerPayments: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(payments)
        .where(eq(payments.customerId, input.customerId))
        .orderBy(desc(payments.createdAt));

      return results.map((p) => ({
        id: p.id,
        invoiceId: p.invoiceId,
        jobId: p.jobId,
        quoteId: p.quoteId,
        amount: p.amount,
        method: p.method,
        paymentType: p.paymentType,
        status: p.status,
        cardLast4: p.cardLast4,
        createdAt: p.createdAt.toISOString(),
      }));
    }),
});
