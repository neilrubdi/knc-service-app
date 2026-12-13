import * as z from "zod";
import { createTRPCRouter, publicProcedure, adminProcedure } from "../create-context";
import { db, initDatabase } from "../../db";
import { quoteRequests, notifications } from "../../db/schema";
import { eq, desc } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

async function generateKNCReference(): Promise<string> {
  const allQuotes = await db.select().from(quoteRequests);
  const nextNum = allQuotes.length + 1;
  return `KNC${String(nextNum).padStart(3, "0")}`;
}

async function createNotification(userId: string, title: string, message: string, type: string, relatedId?: string, relatedType?: string) {
  try {
    const id = generateId("notif");
    await db.insert(notifications).values({
      id,
      userId,
      title,
      message,
      type,
      relatedId: relatedId ?? null,
      relatedType: relatedType ?? null,
    });
    console.log("[QuoteRequests] Notification created for user:", userId);
  } catch (err: any) {
    console.error("[QuoteRequests] Failed to create notification:", err?.message);
  }
}

export const quoteRequestsRouter = createTRPCRouter({
  create: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
        customerName: z.string(),
        customerEmail: z.string().optional(),
        customerPhone: z.string().optional(),
        service: z.string(),
        description: z.string(),
        address: z.string().optional(),
        preferredDate: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const id = generateId("qreq");
      const referenceNumber = await generateKNCReference();

      const [created] = await db
        .insert(quoteRequests)
        .values({
          id,
          referenceNumber,
          customerId: input.customerId,
          customerName: input.customerName,
          customerEmail: input.customerEmail ?? null,
          customerPhone: input.customerPhone ?? null,
          service: input.service,
          description: input.description,
          address: input.address ?? null,
          preferredDate: input.preferredDate ?? null,
          status: "pending",
        })
        .returning();

      await createNotification(
        input.customerId,
        "Quote Request Submitted",
        `Your quote request (Ref: ${referenceNumber}) for ${input.service} has been submitted. We will get back to you shortly.`,
        "info",
        created.id,
        "quote_request"
      );

      console.log("[QuoteRequests] Created:", created.id, "ref:", referenceNumber);
      return {
        id: created.id,
        referenceNumber,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  getByCustomer: publicProcedure
    .input(z.object({ customerId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(quoteRequests)
        .where(eq(quoteRequests.customerId, input.customerId))
        .orderBy(desc(quoteRequests.createdAt));

      return results.map((q) => ({
        id: q.id,
        referenceNumber: (q as any).referenceNumber ?? "",
        customerId: q.customerId,
        customerName: q.customerName,
        service: q.service,
        description: q.description,
        address: q.address ?? "",
        preferredDate: q.preferredDate ?? "",
        status: q.status,
        createdAt: q.createdAt.toISOString(),
      }));
    }),

  getAll: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();

      const results = await db
        .select()
        .from(quoteRequests)
        .orderBy(desc(quoteRequests.createdAt));

      return results.map((q) => ({
        id: q.id,
        referenceNumber: (q as any).referenceNumber ?? "",
        customerId: q.customerId,
        customerName: q.customerName,
        customerEmail: q.customerEmail ?? "",
        customerPhone: q.customerPhone ?? "",
        service: q.service,
        description: q.description,
        address: q.address ?? "",
        preferredDate: q.preferredDate ?? "",
        status: q.status,
        createdAt: q.createdAt.toISOString(),
      }));
    }),

  updateStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        requestId: z.string(),
        status: z.enum(["pending", "quoted", "declined", "approved"]),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(quoteRequests)
        .where(eq(quoteRequests.id, input.requestId))
        .limit(1);

      await db
        .update(quoteRequests)
        .set({ status: input.status })
        .where(eq(quoteRequests.id, input.requestId));

      if (existing) {
        const ref = (existing as any).referenceNumber ?? input.requestId.substring(0, 12);
        const statusLabel = input.status === "quoted" ? "accepted" : input.status === "declined" ? "declined" : input.status;
        await createNotification(
          existing.customerId,
          `Quote ${statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}`,
          `Your quote request (Ref: ${ref}) for ${existing.service} has been ${statusLabel}.`,
          "info",
          input.requestId,
          "quote_request"
        );
      }

      console.log("[QuoteRequests] Status updated:", input.requestId, "->", input.status);
      return { success: true };
    }),
});
