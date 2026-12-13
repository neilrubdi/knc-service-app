import * as z from "zod";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase } from "../../db";
import { reviews, users } from "../../db/schema";
import { eq, desc, and } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

export const reviewsRouter = createTRPCRouter({
  create: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        customerId: z.string(),
        workerId: z.string(),
        rating: z.number().min(1).max(5),
        comment: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const existing = await db
        .select()
        .from(reviews)
        .where(and(eq(reviews.jobId, input.jobId), eq(reviews.customerId, input.customerId)))
        .limit(1);

      if (existing.length > 0) {
        throw new TRPCError({ code: "CONFLICT", message: "You have already reviewed this job." });
      }

      const id = generateId("review");
      const [created] = await db
        .insert(reviews)
        .values({
          id,
          jobId: input.jobId,
          customerId: input.customerId,
          workerId: input.workerId,
          rating: input.rating,
          comment: input.comment ?? null,
        })
        .returning();

      console.log("[Reviews] Created review:", created.id, "rating:", input.rating);
      return {
        id: created.id,
        rating: created.rating,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  getByJob: publicProcedure
    .input(z.object({ jobId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(reviews)
        .where(eq(reviews.jobId, input.jobId))
        .limit(1);

      if (results.length === 0) return null;

      const r = results[0];
      const [customer] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, r.customerId))
        .limit(1);

      return {
        id: r.id,
        jobId: r.jobId,
        customerId: r.customerId,
        customerName: customer?.name ?? "Customer",
        workerId: r.workerId,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
      };
    }),

  getByWorker: publicProcedure
    .input(z.object({ workerId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(reviews)
        .where(eq(reviews.workerId, input.workerId))
        .orderBy(desc(reviews.createdAt));

      const enriched = await Promise.all(
        results.map(async (r) => {
          const [customer] = await db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, r.customerId))
            .limit(1);
          return {
            id: r.id,
            jobId: r.jobId,
            customerId: r.customerId,
            customerName: customer?.name ?? "Customer",
            workerId: r.workerId,
            rating: r.rating,
            comment: r.comment,
            createdAt: r.createdAt.toISOString(),
          };
        })
      );

      return enriched;
    }),

  getWorkerAvgRating: publicProcedure
    .input(z.object({ workerId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(reviews)
        .where(eq(reviews.workerId, input.workerId));

      if (results.length === 0) return { avgRating: 0, totalReviews: 0 };

      const total = results.reduce((sum, r) => sum + r.rating, 0);
      return {
        avgRating: Math.round((total / results.length) * 10) / 10,
        totalReviews: results.length,
      };
    }),
});
