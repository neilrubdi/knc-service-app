import * as z from "zod";
import { createTRPCRouter, adminProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase } from "../../db";
import { quotes, invoices, payments, auditLogs } from "../../db/schema";
import { eq, desc } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

function sanitizeAmount(value: string): string {
  const cleaned = value.replace(/[£$€,\s]/g, '').trim();
  const num = parseFloat(cleaned);
  if (isNaN(num) || !isFinite(num) || num < 0) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Invalid amount: "${value}". Please enter a valid number.` });
  }
  return num.toFixed(2);
}

async function logAuditAction(
  actorUserId: string,
  targetType: string,
  targetId: string,
  actionType: string,
  oldValue?: unknown,
  newValue?: unknown
) {
  await db.insert(auditLogs).values({
    id: generateId("audit"),
    actorUserId,
    targetType,
    targetId,
    actionType,
    oldValue: oldValue ? JSON.parse(JSON.stringify(oldValue)) : null,
    newValue: newValue ? JSON.parse(JSON.stringify(newValue)) : null,
  });
  console.log(`Audit: ${actionType} on ${targetType}/${targetId} by ${actorUserId}`);
}

export const financeRouter = createTRPCRouter({
  getQuotes: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();
      const results = await db.select().from(quotes).orderBy(desc(quotes.createdAt));
      return results.map((q) => ({
        id: q.id,
        jobId: q.jobId,
        customerName: q.customerName,
        amount: q.amount,
        status: q.status,
        description: q.description,
        createdAt: q.createdAt.toISOString(),
        updatedAt: q.updatedAt.toISOString(),
      }));
    }),

  createQuote: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        jobId: z.string(),
        customerId: z.string().optional(),
        customerName: z.string(),
        amount: z.string(),
        depositPercent: z.string().optional(),
        description: z.string().optional(),
        sendToCustomer: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const id = generateId("quote");
      const amount = sanitizeAmount(input.amount);
      const rawDepositPct = input.depositPercent ?? "30";
      const depositPctNum = parseFloat(rawDepositPct.replace(/[%,\s]/g, ''));
      const depositPct = (isNaN(depositPctNum) ? 30 : depositPctNum).toFixed(2);
      const depositAmt = (parseFloat(amount) * parseFloat(depositPct) / 100).toFixed(2);

      console.log(`[Finance] Creating quote: amount=${amount}, depositPct=${depositPct}, depositAmt=${depositAmt}`);

      const [created] = await db
        .insert(quotes)
        .values({
          id,
          jobId: input.jobId,
          customerId: input.customerId ?? null,
          customerName: input.customerName,
          amount,
          depositPercent: depositPct,
          depositAmount: depositAmt,
          status: "pending",
          description: input.description ?? null,
          sentToCustomer: input.sendToCustomer ? "true" : "false",
        })
        .returning();

      try {
        const { jobs } = await import("../../db/schema");
        await db
          .update(jobs)
          .set({ quotedPrice: amount, updatedAt: new Date() })
          .where(eq(jobs.id, input.jobId));
        console.log(`[Finance] Updated job ${input.jobId} quotedPrice to ${input.amount}`);
      } catch (err: any) {
        console.error("[Finance] Failed to update job quotedPrice:", err?.message);
      }

      await logAuditAction(input.adminUserId, "quote", id, "create_quote", null, {
        jobId: input.jobId,
        amount: input.amount,
        customerName: input.customerName,
        depositPercent: depositPct,
        sentToCustomer: input.sendToCustomer ?? false,
      });

      console.log(`Admin ${input.adminUserId} created quote ${id} (sent: ${input.sendToCustomer ?? false})`);
      return {
        id: created.id,
        jobId: created.jobId,
        customerName: created.customerName,
        amount: created.amount,
        depositPercent: created.depositPercent,
        depositAmount: created.depositAmount,
        status: created.status,
        sentToCustomer: created.sentToCustomer === "true",
        createdAt: created.createdAt.toISOString(),
      };
    }),

  updateQuoteStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        quoteId: z.string(),
        status: z.enum(["pending", "approved", "rejected"]),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(quotes).where(eq(quotes.id, input.quoteId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });

      const oldStatus = existing.status;
      await db
        .update(quotes)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(quotes.id, input.quoteId));

      await logAuditAction(input.adminUserId, "quote", input.quoteId, "update_quote_status", { status: oldStatus }, { status: input.status });
      console.log(`Admin ${input.adminUserId} updated quote ${input.quoteId} status to ${input.status}`);
      return { success: true };
    }),

  updateQuote: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        quoteId: z.string(),
        amount: z.string().optional(),
        description: z.string().optional(),
        customerName: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(quotes).where(eq(quotes.id, input.quoteId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });

      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (input.amount !== undefined) updates.amount = input.amount;
      if (input.description !== undefined) updates.description = input.description;
      if (input.customerName !== undefined) updates.customerName = input.customerName;

      await db.update(quotes).set(updates).where(eq(quotes.id, input.quoteId));

      await logAuditAction(input.adminUserId, "quote", input.quoteId, "update_quote", { amount: existing.amount, description: existing.description }, updates);
      console.log(`Admin ${input.adminUserId} updated quote ${input.quoteId}`);
      return { success: true };
    }),

  deleteQuote: adminProcedure
    .input(z.object({ adminUserId: z.string(), quoteId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(quotes).where(eq(quotes.id, input.quoteId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found" });

      await db.delete(quotes).where(eq(quotes.id, input.quoteId));
      await logAuditAction(input.adminUserId, "quote", input.quoteId, "delete_quote", existing, null);
      console.log(`Admin ${input.adminUserId} deleted quote ${input.quoteId}`);
      return { success: true };
    }),

  getInvoices: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();
      const results = await db.select().from(invoices).orderBy(desc(invoices.createdAt));
      return results.map((inv) => ({
        id: inv.id,
        jobId: inv.jobId,
        quoteId: inv.quoteId,
        customerName: inv.customerName,
        amount: inv.amount,
        status: inv.status,
        dueDate: inv.dueDate?.toISOString() ?? null,
        description: inv.description,
        createdAt: inv.createdAt.toISOString(),
        updatedAt: inv.updatedAt.toISOString(),
      }));
    }),

  createInvoice: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        jobId: z.string(),
        quoteId: z.string().optional(),
        customerName: z.string(),
        amount: z.string(),
        dueDate: z.string().optional(),
        description: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const id = generateId("inv");
      const [created] = await db
        .insert(invoices)
        .values({
          id,
          jobId: input.jobId,
          quoteId: input.quoteId ?? null,
          customerName: input.customerName,
          amount: input.amount,
          status: "draft",
          dueDate: input.dueDate ? new Date(input.dueDate) : null,
          description: input.description ?? null,
        })
        .returning();

      await logAuditAction(input.adminUserId, "invoice", id, "create_invoice", null, {
        jobId: input.jobId,
        amount: input.amount,
        customerName: input.customerName,
      });

      console.log(`Admin ${input.adminUserId} created invoice ${id}`);
      return {
        id: created.id,
        jobId: created.jobId,
        customerName: created.customerName,
        amount: created.amount,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  updateInvoiceStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        invoiceId: z.string(),
        status: z.enum(["draft", "sent", "paid", "overdue"]),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(invoices).where(eq(invoices.id, input.invoiceId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });

      const oldStatus = existing.status;
      await db
        .update(invoices)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(invoices.id, input.invoiceId));

      await logAuditAction(input.adminUserId, "invoice", input.invoiceId, "update_invoice_status", { status: oldStatus }, { status: input.status });
      console.log(`Admin ${input.adminUserId} updated invoice ${input.invoiceId} status to ${input.status}`);
      return { success: true };
    }),

  updateInvoice: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        invoiceId: z.string(),
        amount: z.string().optional(),
        description: z.string().optional(),
        customerName: z.string().optional(),
        dueDate: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(invoices).where(eq(invoices.id, input.invoiceId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });

      const updates: Record<string, unknown> = { updatedAt: new Date() };
      if (input.amount !== undefined) updates.amount = input.amount;
      if (input.description !== undefined) updates.description = input.description;
      if (input.customerName !== undefined) updates.customerName = input.customerName;
      if (input.dueDate !== undefined) updates.dueDate = new Date(input.dueDate);

      await db.update(invoices).set(updates).where(eq(invoices.id, input.invoiceId));

      await logAuditAction(input.adminUserId, "invoice", input.invoiceId, "update_invoice", { amount: existing.amount, description: existing.description }, updates);
      console.log(`Admin ${input.adminUserId} updated invoice ${input.invoiceId}`);
      return { success: true };
    }),

  deleteInvoice: adminProcedure
    .input(z.object({ adminUserId: z.string(), invoiceId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(invoices).where(eq(invoices.id, input.invoiceId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Invoice not found" });

      await db.delete(invoices).where(eq(invoices.id, input.invoiceId));
      await logAuditAction(input.adminUserId, "invoice", input.invoiceId, "delete_invoice", existing, null);
      console.log(`Admin ${input.adminUserId} deleted invoice ${input.invoiceId}`);
      return { success: true };
    }),

  getPayments: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();
      const results = await db.select().from(payments).orderBy(desc(payments.createdAt));
      return results.map((p) => ({
        id: p.id,
        invoiceId: p.invoiceId,
        customerName: p.customerName,
        amount: p.amount,
        method: p.method,
        status: p.status,
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      }));
    }),

  createPayment: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        invoiceId: z.string(),
        customerName: z.string(),
        amount: z.string(),
        method: z.string(),
        notes: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const id = generateId("pay");
      const [created] = await db
        .insert(payments)
        .values({
          id,
          invoiceId: input.invoiceId,
          customerName: input.customerName,
          amount: input.amount,
          method: input.method,
          status: "completed",
          notes: input.notes ?? null,
        })
        .returning();

      await logAuditAction(input.adminUserId, "payment", id, "create_payment", null, {
        invoiceId: input.invoiceId,
        amount: input.amount,
        method: input.method,
      });

      console.log(`Admin ${input.adminUserId} recorded payment ${id}`);
      return {
        id: created.id,
        invoiceId: created.invoiceId,
        customerName: created.customerName,
        amount: created.amount,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  updatePaymentStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        paymentId: z.string(),
        status: z.enum(["completed", "refunded", "pending"]),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(payments).where(eq(payments.id, input.paymentId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found" });

      const oldStatus = existing.status;
      await db
        .update(payments)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(payments.id, input.paymentId));

      await logAuditAction(input.adminUserId, "payment", input.paymentId, "update_payment_status", { status: oldStatus }, { status: input.status });
      console.log(`Admin ${input.adminUserId} updated payment ${input.paymentId} status to ${input.status}`);
      return { success: true };
    }),

  deletePayment: adminProcedure
    .input(z.object({ adminUserId: z.string(), paymentId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();
      const [existing] = await db.select().from(payments).where(eq(payments.id, input.paymentId)).limit(1);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Payment not found" });

      await db.delete(payments).where(eq(payments.id, input.paymentId));
      await logAuditAction(input.adminUserId, "payment", input.paymentId, "delete_payment", existing, null);
      console.log(`Admin ${input.adminUserId} deleted payment ${input.paymentId}`);
      return { success: true };
    }),
});
