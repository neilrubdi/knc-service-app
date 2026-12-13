import * as z from "zod";
import { createTRPCRouter, adminProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase } from "../../db";
import { users, auditLogs, disputes, jobs, documents } from "../../db/schema";
import { eq, desc, and, count } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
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
  // Audit action logged
}

export const adminRouter = createTRPCRouter({
  getStats: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();

      const allUsers = await db.select().from(users);
      const totalUsers = allUsers.length;
      const totalCustomers = allUsers.filter((u) => u.role === "customer").length;
      const totalWorkers = allUsers.filter((u) => u.role === "worker").length;

      const openDisputesResult = await db
        .select({ count: count() })
        .from(disputes)
        .where(eq(disputes.status, "open"));

      const allJobs = await db.select().from(jobs);
      const activeJobs = allJobs.filter(
        (j) => j.status === "pending" || j.status === "confirmed" || j.status === "in_progress" || j.status === "waiting_parts"
      ).length;
      const completedJobs = allJobs.filter((j) => j.status === "completed").length;

      return {
        totalUsers,
        totalCustomers,
        totalWorkers,
        activeJobs,
        completedJobs,
        openDisputes: openDisputesResult[0]?.count ?? 0,
      };
    }),

  getUsers: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        role: z.enum(["customer", "worker", "admin", "all"]).optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      let query = db.select().from(users).orderBy(desc(users.createdAt));

      if (input.role && input.role !== "all") {
        const results = await db
          .select()
          .from(users)
          .where(eq(users.role, input.role))
          .orderBy(desc(users.createdAt));
        return results.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone ?? "",
          role: u.role,
          status: u.status ?? "active",
          availableForJobs: u.availableForJobs ?? true,
          createdAt: u.createdAt.toISOString(),
        }));
      }

      const results = await query;
      return results.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone ?? "",
        role: u.role,
        status: u.status ?? "active",
        availableForJobs: u.availableForJobs ?? true,
        createdAt: u.createdAt.toISOString(),
      }));
    }),

  suspendUser: adminProcedure
    .input(z.object({ adminUserId: z.string(), userId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();

      const [target] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

      const oldStatus = target.status ?? "active";
      await db.update(users).set({ status: "suspended" }).where(eq(users.id, input.userId));

      await logAuditAction(
        input.adminUserId,
        "user",
        input.userId,
        "suspend_user",
        { status: oldStatus },
        { status: "suspended" }
      );

      // User suspended
      return { success: true };
    }),

  activateUser: adminProcedure
    .input(z.object({ adminUserId: z.string(), userId: z.string() }))
    .mutation(async ({ input }) => {
      await initDatabase();

      const [target] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
      if (!target) throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });

      const oldStatus = target.status ?? "active";
      await db.update(users).set({ status: "active" }).where(eq(users.id, input.userId));

      await logAuditAction(
        input.adminUserId,
        "user",
        input.userId,
        "activate_user",
        { status: oldStatus },
        { status: "active" }
      );

      // User activated
      return { success: true };
    }),

  getDisputes: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        status: z.enum(["open", "under_review", "resolved", "all"]).optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      let results;
      if (input.status && input.status !== "all") {
        results = await db
          .select()
          .from(disputes)
          .where(eq(disputes.status, input.status))
          .orderBy(desc(disputes.createdAt));
      } else {
        results = await db.select().from(disputes).orderBy(desc(disputes.createdAt));
      }

      const enriched = await Promise.all(
        results.map(async (d) => {
          const [opener] = await db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, d.openedByUserId))
            .limit(1);
          return {
            id: d.id,
            jobId: d.jobId,
            openedByUserId: d.openedByUserId,
            openedByName: opener?.name ?? "Unknown",
            status: d.status,
            adminNotes: d.adminNotes,
            resolutionNote: d.resolutionNote,
            createdAt: d.createdAt.toISOString(),
            resolvedAt: d.resolvedAt?.toISOString() ?? null,
          };
        })
      );

      return enriched;
    }),

  createDispute: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        jobId: z.string(),
        adminNotes: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const id = generateId("dispute");
      const [created] = await db
        .insert(disputes)
        .values({
          id,
          jobId: input.jobId,
          openedByUserId: input.adminUserId,
          status: "open",
          adminNotes: input.adminNotes ?? null,
        })
        .returning();

      await logAuditAction(input.adminUserId, "dispute", id, "create_dispute", null, {
        jobId: input.jobId,
        status: "open",
      });

      // Dispute created
      return {
        id: created.id,
        jobId: created.jobId,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),

  resolveDispute: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        disputeId: z.string(),
        resolutionNote: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(disputes)
        .where(eq(disputes.id, input.disputeId))
        .limit(1);

      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Dispute not found" });

      const oldStatus = existing.status;
      await db
        .update(disputes)
        .set({
          status: "resolved",
          resolutionNote: input.resolutionNote,
          resolvedAt: new Date(),
        })
        .where(eq(disputes.id, input.disputeId));

      await logAuditAction(
        input.adminUserId,
        "dispute",
        input.disputeId,
        "resolve_dispute",
        { status: oldStatus },
        { status: "resolved", resolutionNote: input.resolutionNote }
      );

      // Dispute resolved
      return { success: true };
    }),

  updateDisputeNotes: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        disputeId: z.string(),
        adminNotes: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(disputes)
        .where(eq(disputes.id, input.disputeId))
        .limit(1);

      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Dispute not found" });

      await db
        .update(disputes)
        .set({ adminNotes: input.adminNotes })
        .where(eq(disputes.id, input.disputeId));

      await logAuditAction(
        input.adminUserId,
        "dispute",
        input.disputeId,
        "update_dispute_notes",
        { adminNotes: existing.adminNotes },
        { adminNotes: input.adminNotes }
      );

      return { success: true };
    }),

  getCustomers: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();

      const customers = await db
        .select()
        .from(users)
        .where(eq(users.role, "customer"))
        .orderBy(desc(users.createdAt));

      return customers.map((c) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        phone: c.phone ?? "",
        status: c.status ?? "active",
      }));
    }),

  getWorkers: adminProcedure
    .input(z.object({ adminUserId: z.string() }))
    .query(async () => {
      await initDatabase();

      const workers = await db
        .select()
        .from(users)
        .where(eq(users.role, "worker"))
        .orderBy(desc(users.createdAt));

      const enriched = await Promise.all(
        workers.map(async (w) => {
          const workerDocs = await db
            .select()
            .from(documents)
            .where(eq(documents.userId, w.id))
            .orderBy(desc(documents.createdAt));

          return {
            id: w.id,
            name: w.name,
            email: w.email,
            phone: w.phone ?? "",
            status: w.status ?? "active",
            availableForJobs: w.availableForJobs ?? true,
            specialty: (w as any).specialty ?? "",
            qualifications: workerDocs.map((d) => ({
              id: d.id,
              name: d.name,
              type: d.type,
              status: d.status,
              expiryDate: d.expiryDate ?? "",
            })),
          };
        })
      );

      return enriched;
    }),

  getWorkerDocuments: adminProcedure
    .input(z.object({ adminUserId: z.string(), workerId: z.string() }))
    .query(async ({ input }) => {
      await initDatabase();

      const workerDocs = await db
        .select()
        .from(documents)
        .where(eq(documents.userId, input.workerId))
        .orderBy(desc(documents.createdAt));

      return workerDocs.map((d) => ({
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

  getAuditLogs: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        targetType: z.string().optional(),
        actorUserId: z.string().optional(),
        limit: z.number().min(1).max(100).optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      let results;
      const lim = input.limit ?? 50;

      if (input.targetType && input.actorUserId) {
        results = await db
          .select()
          .from(auditLogs)
          .where(
            and(
              eq(auditLogs.targetType, input.targetType),
              eq(auditLogs.actorUserId, input.actorUserId)
            )
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(lim);
      } else if (input.targetType) {
        results = await db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.targetType, input.targetType))
          .orderBy(desc(auditLogs.createdAt))
          .limit(lim);
      } else if (input.actorUserId) {
        results = await db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorUserId, input.actorUserId))
          .orderBy(desc(auditLogs.createdAt))
          .limit(lim);
      } else {
        results = await db
          .select()
          .from(auditLogs)
          .orderBy(desc(auditLogs.createdAt))
          .limit(lim);
      }

      const enriched = await Promise.all(
        results.map(async (log) => {
          const [actor] = await db
            .select({ name: users.name })
            .from(users)
            .where(eq(users.id, log.actorUserId))
            .limit(1);
          return {
            id: log.id,
            actorUserId: log.actorUserId,
            actorName: actor?.name ?? "Unknown",
            targetType: log.targetType,
            targetId: log.targetId,
            actionType: log.actionType,
            oldValue: log.oldValue as Record<string, unknown> | null,
            newValue: log.newValue as Record<string, unknown> | null,
            createdAt: log.createdAt.toISOString(),
          };
        })
      );

      return enriched;
    }),
});
