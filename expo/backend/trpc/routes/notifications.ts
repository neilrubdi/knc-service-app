import * as z from "zod";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { db, initDatabase } from "../../db";
import { notifications } from "../../db/schema";
import { eq, desc, and } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

export const notificationsRouter = createTRPCRouter({
  getByUser: publicProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();
      console.log("[Notifications] Fetching for user:", input.userId);

      const results = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, input.userId))
        .orderBy(desc(notifications.createdAt));

      return results.map((n) => ({
        id: n.id,
        userId: n.userId,
        title: n.title,
        message: n.message,
        type: n.type,
        relatedId: n.relatedId,
        relatedType: n.relatedType,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      }));
    }),

  markRead: publicProcedure
    .input(z.object({ notificationId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();

      await db
        .update(notifications)
        .set({ read: true })
        .where(eq(notifications.id, input.notificationId));

      console.log("[Notifications] Marked as read:", input.notificationId);
      return { success: true };
    }),

  markAllRead: publicProcedure
    .input(z.object({ userId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();

      await db
        .update(notifications)
        .set({ read: true })
        .where(and(eq(notifications.userId, input.userId), eq(notifications.read, false)));

      console.log("[Notifications] Marked all as read for:", input.userId);
      return { success: true };
    }),

  create: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        title: z.string(),
        message: z.string(),
        type: z.enum(["info", "job", "payment", "alert", "system"]).default("info"),
        relatedId: z.string().optional(),
        relatedType: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const id = generateId("notif");
      const [created] = await db
        .insert(notifications)
        .values({
          id,
          userId: input.userId,
          title: input.title,
          message: input.message,
          type: input.type,
          relatedId: input.relatedId ?? null,
          relatedType: input.relatedType ?? null,
        })
        .returning();

      console.log("[Notifications] Created:", created.id, "for user:", input.userId);
      return {
        id: created.id,
        title: created.title,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  getUnreadCount: publicProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const results = await db
        .select()
        .from(notifications)
        .where(and(eq(notifications.userId, input.userId), eq(notifications.read, false)));

      return { count: results.length };
    }),
});
