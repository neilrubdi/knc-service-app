import * as z from "zod";
import { createTRPCRouter, publicProcedure, adminProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase } from "../../db";
import { documents } from "../../db/schema";
import { eq, desc } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

export const documentsRouter = createTRPCRouter({
  getByUser: publicProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();
      console.log("[Documents] Fetching for user:", input.userId);

      const results = await db
        .select()
        .from(documents)
        .where(eq(documents.userId, input.userId))
        .orderBy(desc(documents.createdAt));

      return results.map((d) => ({
        id: d.id,
        userId: d.userId,
        name: d.name,
        type: d.type,
        description: d.description ?? "",
        expiryDate: d.expiryDate ?? "",
        imageData: d.imageData ?? "",
        status: d.status,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      }));
    }),

  create: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        name: z.string(),
        type: z.enum([
          "gas_safe",
          "electrical_cert",
          "cscs_card",
          "public_liability",
          "professional_indemnity",
          "trade_qualification",
          "dbs_check",
          "first_aid",
          "asbestos_awareness",
          "other",
        ]),
        description: z.string().optional(),
        expiryDate: z.string().optional(),
        imageData: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const id = generateId("doc");
      const [created] = await db
        .insert(documents)
        .values({
          id,
          userId: input.userId,
          name: input.name,
          type: input.type,
          description: input.description ?? null,
          expiryDate: input.expiryDate ?? null,
          imageData: input.imageData ?? null,
          status: "pending",
        })
        .returning();

      console.log("[Documents] Created:", created.id, "for user:", input.userId);
      return {
        id: created.id,
        name: created.name,
        type: created.type,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  updateStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        documentId: z.string(),
        status: z.enum(["pending", "verified", "rejected", "expired"]),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(documents)
        .where(eq(documents.id, input.documentId))
        .limit(1);

      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Document not found" });
      }

      await db
        .update(documents)
        .set({ status: input.status, updatedAt: new Date() })
        .where(eq(documents.id, input.documentId));

      console.log("[Documents] Status updated:", input.documentId, "->", input.status);
      return { success: true };
    }),

  delete: publicProcedure
    .input(z.object({ documentId: z.string(), userId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(documents)
        .where(eq(documents.id, input.documentId))
        .limit(1);

      if (!existing || existing.userId !== input.userId) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Document not found" });
      }

      await db.delete(documents).where(eq(documents.id, input.documentId));
      console.log("[Documents] Deleted:", input.documentId);
      return { success: true };
    }),

  getAllDocuments: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();

      const results = await db
        .select()
        .from(documents)
        .orderBy(desc(documents.createdAt));

      return results.map((d) => ({
        id: d.id,
        userId: d.userId,
        name: d.name,
        type: d.type,
        description: d.description ?? "",
        expiryDate: d.expiryDate ?? "",
        imageData: d.imageData ?? "",
        status: d.status,
        createdAt: d.createdAt.toISOString(),
        updatedAt: d.updatedAt.toISOString(),
      }));
    }),
});
