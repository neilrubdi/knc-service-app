import * as z from "zod";
import { createTRPCRouter, publicProcedure, adminProcedure } from "../create-context";
import { db, initDatabase } from "../../db";
import { jobs, notifications, users, quotes } from "../../db/schema";
import { eq, desc, and, or, isNotNull, ne } from "drizzle-orm";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

async function generateJobId(): Promise<string> {
  try {
    const allJobs = await db.select({ id: jobs.id }).from(jobs);
    const kncNumbers = allJobs
      .map((j) => j.id)
      .filter((id) => id.startsWith('KNC'))
      .map((id) => parseInt(id.replace('KNC', ''), 10))
      .filter((n) => !isNaN(n));
    const nextNum = kncNumbers.length > 0 ? Math.max(...kncNumbers) + 1 : 1;
    return `KNC${String(nextNum).padStart(3, '0')}`;
  } catch (err: any) {
    console.error('[Jobs] Failed to generate KNC ID, using fallback:', err?.message);
    return `KNC${Date.now().toString().slice(-6)}`;
  }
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
    console.log("[Jobs] Notification created for user:", userId, "title:", title);
  } catch (err: any) {
    console.error("[Jobs] Failed to create notification:", err?.message);
  }
}

export const jobsRouter = createTRPCRouter({
  create: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        customerName: z.string(),
        customerEmail: z.string().optional(),
        customerPhone: z.string().optional(),
        service: z.string(),
        description: z.string(),
        address: z.string(),
        date: z.string(),
        time: z.string(),
        priority: z.enum(["normal", "urgent", "emergency"]).default("normal"),
        workerId: z.string(),
        workerName: z.string(),
        estimatedDuration: z.string().optional(),
        quotedPrice: z.string().optional(),
        propertyType: z.string().optional(),
        propertyName: z.string().optional(),
        accessNotes: z.string().optional(),
        workInstructions: z.array(z.string()).optional(),
        notes: z.string().optional(),
        jobImages: z.array(z.string()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const id = await generateJobId();
      const customerId = `cust_${Date.now().toString(36)}`;

      console.log("[Jobs] Creating job:", id, "for worker:", input.workerId);

      const now = new Date();
      const deadline = new Date(now.getTime() + 40 * 60 * 1000);

      const [created] = await db
        .insert(jobs)
        .values({
          id,
          customerId,
          customerName: input.customerName,
          customerEmail: input.customerEmail ?? null,
          customerPhone: input.customerPhone ?? null,
          service: input.service,
          description: input.description,
          status: "pending",
          date: input.date,
          time: input.time,
          address: input.address,
          workerId: input.workerId,
          workerName: input.workerName,
          priority: input.priority,
          estimatedDuration: input.estimatedDuration ?? null,
          quotedPrice: input.quotedPrice ?? null,
          propertyType: input.propertyType ?? null,
          propertyName: input.propertyName ?? null,
          accessNotes: input.accessNotes ?? null,
          workInstructions: input.workInstructions ? JSON.parse(JSON.stringify(input.workInstructions)) : null,
          notes: input.notes ?? null,
          evidence: null,
          completionNotes: null,
          jobImages: input.jobImages ? JSON.parse(JSON.stringify(input.jobImages)) : null,
          assignedAt: now,
          acceptanceDeadline: deadline,
          lastReminderAt: now,
          reminderCount: 0,
        })
        .returning();

      console.log("[Jobs] Job created successfully:", created.id);

      if (input.quotedPrice) {
        try {
          const quoteId = generateId("quote");
          const amount = input.quotedPrice;
          const depositPct = "30";
          const depositAmt = String((parseFloat(amount) * 30) / 100);

          const customerUsers = await db
            .select()
            .from(users)
            .where(eq(users.name, input.customerName))
            .limit(1);

          await db.insert(quotes).values({
            id: quoteId,
            jobId: id,
            customerId: customerUsers.length > 0 ? customerUsers[0].id : customerId,
            customerName: input.customerName,
            amount,
            depositPercent: depositPct,
            depositAmount: depositAmt,
            status: "pending",
            description: `Quote for ${input.service}`,
            sentToCustomer: "true",
          });

          console.log("[Jobs] Auto-created quote:", quoteId, "amount:", amount, "for job:", id);
        } catch (err: any) {
          console.error("[Jobs] Failed to auto-create quote:", err?.message);
        }
      }

      await createNotification(
        input.workerId,
        "New Job Assigned - Accept Within 40 Minutes",
        `You have been assigned a new ${input.priority === "emergency" ? "EMERGENCY " : ""}job: ${input.service} at ${input.address} on ${input.date} at ${input.time}. You have 40 minutes to accept this job before it is reassigned.`,
        "job",
        id,
        "job"
      );

      const customerUsers = await db
        .select()
        .from(users)
        .where(eq(users.name, input.customerName))
        .limit(1);

      if (customerUsers.length > 0) {
        await createNotification(
          customerUsers[0].id,
          "Job Booked",
          `Your ${input.service} job has been scheduled for ${input.date} at ${input.time}. Tradesperson: ${input.workerName}.`,
          "job",
          id,
          "job"
        );
      }

      return {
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
      };
    }),

  getWorkerJobs: publicProcedure
    .input(
      z.object({
        workerId: z.string(),
        status: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      console.log("[Jobs] Fetching jobs for worker:", input.workerId);

      let results;
      if (input.status && input.status !== "all") {
        results = await db
          .select()
          .from(jobs)
          .where(and(eq(jobs.workerId, input.workerId), eq(jobs.status, input.status)))
          .orderBy(desc(jobs.createdAt));
      } else {
        results = await db
          .select()
          .from(jobs)
          .where(eq(jobs.workerId, input.workerId))
          .orderBy(desc(jobs.createdAt));
      }

      console.log("[Jobs] Found", results.length, "jobs for worker:", input.workerId);

      return results.map((j) => ({
        id: j.id,
        customerId: j.customerId ?? "",
        customerName: j.customerName,
        customerPhone: j.status === "completed" ? "***REDACTED***" : (j.customerPhone ?? ""),
        customerEmail: j.status === "completed" ? "***REDACTED***" : (j.customerEmail ?? ""),
        service: j.service,
        description: j.description,
        status: j.status,
        date: j.date,
        time: j.time,
        address: j.address,
        workerId: j.workerId,
        workerName: j.workerName,
        priority: j.priority,
        estimatedDuration: j.estimatedDuration ?? "",
        quotedPrice: j.quotedPrice ?? "",
        propertyType: j.propertyType ?? "residential",
        propertyName: j.propertyName ?? "",
        accessNotes: j.accessNotes ?? "",
        workInstructions: (j.workInstructions as string[] | null) ?? [],
        notes: j.notes ?? "",
        evidence: (j.evidence as unknown[] | null) ?? [],
        completionNotes: j.completionNotes ?? "",
        jobImages: (j.jobImages as string[] | null) ?? [],
        adminCompleted: j.adminCompleted ?? false,
        assignedAt: j.assignedAt?.toISOString() ?? null,
        acceptanceDeadline: j.acceptanceDeadline?.toISOString() ?? null,
        createdAt: j.createdAt.toISOString(),
        updatedAt: j.updatedAt.toISOString(),
      }));
    }),

  getAllJobs: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        status: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      let results;
      if (input.status && input.status !== "all") {
        results = await db
          .select()
          .from(jobs)
          .where(eq(jobs.status, input.status))
          .orderBy(desc(jobs.createdAt));
      } else {
        results = await db.select().from(jobs).orderBy(desc(jobs.createdAt));
      }

      return results.map((j) => ({
        id: j.id,
        customerId: j.customerId ?? "",
        customerName: j.customerName,
        service: j.service,
        description: j.description,
        status: j.status,
        date: j.date,
        time: j.time,
        address: j.address,
        workerId: j.workerId,
        workerName: j.workerName,
        priority: j.priority,
        estimatedDuration: j.estimatedDuration ?? "",
        quotedPrice: j.quotedPrice ?? "",
        adminCompleted: j.adminCompleted ?? false,
        createdAt: j.createdAt.toISOString(),
      }));
    }),

  getById: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        userId: z.string().optional(),
        userRole: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      console.log("[Jobs] Fetching job by ID:", input.jobId);

      const results = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      if (results.length === 0) {
        console.log("[Jobs] Job not found:", input.jobId);
        return null;
      }

      const j = results[0];
      const isCompleted = j.status === "completed";
      const isWorker = input.userRole === "worker";
      const hideContact = isCompleted && isWorker;

      console.log("[Jobs] Found job:", j.id, j.service);

      return {
        id: j.id,
        customerId: j.customerId ?? "",
        customerName: j.customerName,
        customerPhone: hideContact ? "***REDACTED***" : (j.customerPhone ?? ""),
        customerEmail: hideContact ? "***REDACTED***" : (j.customerEmail ?? ""),
        service: j.service,
        description: j.description,
        status: j.status,
        date: j.date,
        time: j.time,
        address: j.address,
        workerId: j.workerId,
        workerName: j.workerName,
        priority: j.priority,
        estimatedDuration: j.estimatedDuration ?? "",
        quotedPrice: j.quotedPrice ?? "",
        propertyType: j.propertyType ?? "residential",
        propertyName: j.propertyName ?? "",
        accessNotes: j.accessNotes ?? "",
        workInstructions: (j.workInstructions as string[] | null) ?? [],
        notes: j.notes ?? "",
        evidence: (j.evidence as unknown[] | null) ?? [],
        completionNotes: j.completionNotes ?? "",
        jobImages: (j.jobImages as string[] | null) ?? [],
        adminCompleted: j.adminCompleted ?? false,
        assignedAt: j.assignedAt?.toISOString() ?? null,
        acceptanceDeadline: j.acceptanceDeadline?.toISOString() ?? null,
        createdAt: j.createdAt.toISOString(),
        updatedAt: j.updatedAt.toISOString(),
      };
    }),

  updateStatus: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        status: z.string(),
        completionNotes: z.string().optional(),
        evidence: z.array(z.any()).optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      const updates: Record<string, unknown> = {
        status: input.status,
        updatedAt: new Date(),
      };
      if (input.completionNotes !== undefined) {
        updates.completionNotes = input.completionNotes;
      }
      if (input.evidence !== undefined) {
        updates.evidence = JSON.parse(JSON.stringify(input.evidence));
      }

      await db
        .update(jobs)
        .set(updates)
        .where(eq(jobs.id, input.jobId));

      console.log("[Jobs] Updated job", input.jobId, "status to", input.status);

      if (existing) {
        if (input.status === "completed") {
          const customerUsers = await db
            .select()
            .from(users)
            .where(eq(users.name, existing.customerName))
            .limit(1);
          if (customerUsers.length > 0) {
            await createNotification(
              customerUsers[0].id,
              "Job Completed",
              `Your ${existing.service} job has been marked as completed by the tradesperson. You can now leave a review.`,
              "job",
              input.jobId,
              "job"
            );
          }
        }

        if (input.status === "in_progress") {
          const customerUsers = await db
            .select()
            .from(users)
            .where(eq(users.name, existing.customerName))
            .limit(1);
          if (customerUsers.length > 0) {
            await createNotification(
              customerUsers[0].id,
              "Work Started",
              `The tradesperson has started work on your ${existing.service} job.`,
              "job",
              input.jobId,
              "job"
            );
          }
        }
      }

      return { success: true };
    }),

  adminUpdateStatus: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        jobId: z.string(),
        status: z.string(),
        adminCompleted: z.boolean().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      if (!existing) {
        console.log("[Jobs] Job not found:", input.jobId);
        return { success: false };
      }

      const updates: Record<string, unknown> = {
        status: input.status,
        updatedAt: new Date(),
      };

      if (input.adminCompleted !== undefined) {
        updates.adminCompleted = input.adminCompleted;
      }

      await db
        .update(jobs)
        .set(updates)
        .where(eq(jobs.id, input.jobId));

      console.log("[Jobs] Admin updated job", input.jobId, "status to", input.status);

      await createNotification(
        existing.workerId,
        `Job ${input.status.replace("_", " ")}`,
        `Admin has updated job "${existing.service}" to ${input.status.replace("_", " ")}.`,
        "job",
        input.jobId,
        "job"
      );

      const customerUsers = await db
        .select()
        .from(users)
        .where(eq(users.name, existing.customerName))
        .limit(1);
      if (customerUsers.length > 0) {
        await createNotification(
          customerUsers[0].id,
          `Job Update`,
          `Your ${existing.service} job status has been updated to ${input.status.replace("_", " ")}.`,
          "job",
          input.jobId,
          "job"
        );
      }

      return { success: true };
    }),

  deleteJob: adminProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        jobId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      if (!existing) {
        console.log("[Jobs] Job not found for delete:", input.jobId);
        return { success: false };
      }

      await db.delete(jobs).where(eq(jobs.id, input.jobId));
      console.log("[Jobs] Admin deleted job:", input.jobId);

      await createNotification(
        existing.workerId,
        "Job Deleted",
        `The job "${existing.service}" at ${existing.address} has been removed by admin.`,
        "alert",
        input.jobId,
        "job"
      );

      return { success: true };
    }),

  getCustomerJobs: publicProcedure
    .input(
      z.object({
        customerId: z.string(),
        customerName: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      await initDatabase();

      console.log("[Jobs] Fetching jobs for customer:", input.customerId);

      let results;
      if (input.customerName) {
        results = await db
          .select()
          .from(jobs)
          .where(
            or(
              eq(jobs.customerId, input.customerId),
              eq(jobs.customerName, input.customerName)
            )
          )
          .orderBy(desc(jobs.createdAt));
      } else {
        results = await db
          .select()
          .from(jobs)
          .where(eq(jobs.customerId, input.customerId))
          .orderBy(desc(jobs.createdAt));
      }

      console.log("[Jobs] Found", results.length, "jobs for customer:", input.customerId);

      return results.map((j) => ({
        id: j.id,
        customerId: j.customerId ?? "",
        customerName: j.customerName,
        customerPhone: j.customerPhone ?? "",
        customerEmail: j.customerEmail ?? "",
        service: j.service,
        description: j.description,
        status: j.status,
        date: j.date,
        time: j.time,
        address: j.address,
        workerId: j.workerId,
        workerName: j.workerName,
        priority: j.priority,
        estimatedDuration: j.estimatedDuration ?? "",
        quotedPrice: j.quotedPrice ?? "",
        propertyType: j.propertyType ?? "residential",
        propertyName: j.propertyName ?? "",
        accessNotes: j.accessNotes ?? "",
        workInstructions: (j.workInstructions as string[] | null) ?? [],
        notes: j.notes ?? "",
        evidence: (j.evidence as unknown[] | null) ?? [],
        completionNotes: j.completionNotes ?? "",
        jobImages: (j.jobImages as string[] | null) ?? [],
        adminCompleted: j.adminCompleted ?? false,
        createdAt: j.createdAt.toISOString(),
        updatedAt: j.updatedAt.toISOString(),
      }));
    }),

  acceptJob: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        workerId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const [existing] = await db
        .select()
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);

      if (!existing) {
        console.log("[Jobs] Job not found for accept:", input.jobId);
        return { success: false, message: "Job not found" };
      }

      if (existing.workerId !== input.workerId) {
        console.log("[Jobs] Worker", input.workerId, "is not assigned to job", input.jobId);
        return { success: false, message: "This job has been reassigned to another tradesperson" };
      }

      if (existing.status !== "pending") {
        console.log("[Jobs] Job", input.jobId, "is not pending, status:", existing.status);
        return { success: false, message: "This job is no longer pending acceptance" };
      }

      if (existing.acceptanceDeadline && new Date() > existing.acceptanceDeadline) {
        console.log("[Jobs] Acceptance deadline passed for job:", input.jobId);
        return { success: false, message: "The acceptance deadline has passed. This job may be reassigned." };
      }

      await db
        .update(jobs)
        .set({
          status: "confirmed",
          acceptanceDeadline: null,
          assignedAt: null,
          lastReminderAt: null,
          reminderCount: 0,
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, input.jobId));

      console.log("[Jobs] Worker", input.workerId, "accepted job", input.jobId);

      const admins = await db
        .select()
        .from(users)
        .where(eq(users.role, "admin"));

      for (const admin of admins) {
        await createNotification(
          admin.id,
          "Job Accepted",
          `Tradesperson ${existing.workerName} has accepted the job: ${existing.service} at ${existing.address}.`,
          "job",
          input.jobId,
          "job"
        );
      }

      const customerUsers = await db
        .select()
        .from(users)
        .where(eq(users.name, existing.customerName))
        .limit(1);
      if (customerUsers.length > 0) {
        await createNotification(
          customerUsers[0].id,
          "Tradesperson Confirmed",
          `${existing.workerName} has accepted your ${existing.service} job scheduled for ${existing.date} at ${existing.time}.`,
          "job",
          input.jobId,
          "job"
        );
      }

      return { success: true, message: "Job accepted successfully" };
    }),

  checkDeadlinesAndReminders: publicProcedure
    .input(z.object({ triggerUserId: z.string().optional() }))
    .mutation(async () => {
      await initDatabase();

      const now = new Date();
      console.log("[Jobs] Checking deadlines and reminders at", now.toISOString());

      const pendingJobs = await db
        .select()
        .from(jobs)
        .where(
          and(
            eq(jobs.status, "pending"),
            isNotNull(jobs.acceptanceDeadline)
          )
        );

      let reassigned = 0;
      let reminded = 0;

      for (const job of pendingJobs) {
        if (!job.acceptanceDeadline) continue;

        if (now > job.acceptanceDeadline) {
          console.log("[Jobs] Deadline expired for job:", job.id, "worker:", job.workerId);

          await createNotification(
            job.workerId,
            "Job Reassigned",
            `The job "${job.service}" at ${job.address} has been reassigned because the 40-minute acceptance window expired.`,
            "alert",
            job.id,
            "job"
          );

          const availableWorkers = await db
            .select()
            .from(users)
            .where(
              and(
                eq(users.role, "worker"),
                eq(users.status, "active"),
                eq(users.availableForJobs, true),
                ne(users.id, job.workerId)
              )
            );

          let matchedWorkers = availableWorkers;
          if (job.service) {
            const serviceSpecialty = availableWorkers.filter(
              (w) => w.specialty && job.service.toLowerCase().includes(w.specialty.toLowerCase())
            );
            if (serviceSpecialty.length > 0) {
              matchedWorkers = serviceSpecialty;
            }
          }

          if (matchedWorkers.length === 0) {
            console.log("[Jobs] No available workers to reassign job:", job.id);

            const admins = await db.select().from(users).where(eq(users.role, "admin"));
            for (const admin of admins) {
              await createNotification(
                admin.id,
                "Job Unassigned - No Workers Available",
                `Job "${job.service}" at ${job.address} could not be auto-reassigned. No available tradespersons found. Please reassign manually.`,
                "alert",
                job.id,
                "job"
              );
            }

            await db
              .update(jobs)
              .set({
                acceptanceDeadline: null,
                assignedAt: null,
                updatedAt: new Date(),
              })
              .where(eq(jobs.id, job.id));

            continue;
          }

          const newWorker = matchedWorkers[Math.floor(Math.random() * matchedWorkers.length)];
          const newDeadline = new Date(now.getTime() + 40 * 60 * 1000);

          await db
            .update(jobs)
            .set({
              workerId: newWorker.id,
              workerName: newWorker.name,
              assignedAt: now,
              acceptanceDeadline: newDeadline,
              lastReminderAt: now,
              reminderCount: 0,
              updatedAt: now,
            })
            .where(eq(jobs.id, job.id));

          console.log("[Jobs] Reassigned job", job.id, "to worker:", newWorker.id, newWorker.name);

          await createNotification(
            newWorker.id,
            "New Job Assigned - Accept Within 40 Minutes",
            `You have been assigned a new job: ${job.service} at ${job.address} on ${job.date} at ${job.time}. You have 40 minutes to accept.`,
            "job",
            job.id,
            "job"
          );

          const admins = await db.select().from(users).where(eq(users.role, "admin"));
          for (const admin of admins) {
            await createNotification(
              admin.id,
              "Job Auto-Reassigned",
              `Job "${job.service}" was auto-reassigned from ${job.workerName} to ${newWorker.name} due to acceptance timeout.`,
              "alert",
              job.id,
              "job"
            );
          }

          reassigned++;
        } else {
          const lastReminder = job.lastReminderAt ?? job.assignedAt ?? job.createdAt;
          const minutesSinceLastReminder = (now.getTime() - lastReminder.getTime()) / (1000 * 60);
          const currentReminderCount = job.reminderCount ?? 0;

          if (minutesSinceLastReminder >= 10 && currentReminderCount < 3) {
            const minutesLeft = Math.max(0, Math.ceil((job.acceptanceDeadline.getTime() - now.getTime()) / (1000 * 60)));

            await createNotification(
              job.workerId,
              "Job Acceptance Reminder",
              `You have a job awaiting your acceptance: ${job.service} at ${job.address}. You have ${minutesLeft} minutes remaining to accept before it is reassigned.`,
              "alert",
              job.id,
              "job"
            );

            await db
              .update(jobs)
              .set({
                lastReminderAt: now,
                reminderCount: currentReminderCount + 1,
              })
              .where(eq(jobs.id, job.id));

            console.log("[Jobs] Sent reminder #" + (currentReminderCount + 1) + " for job:", job.id, "to worker:", job.workerId, "minutes left:", minutesLeft);
            reminded++;
          }
        }
      }

      console.log("[Jobs] Deadline check complete. Reassigned:", reassigned, "Reminded:", reminded);
      return { reassigned, reminded, checked: pendingJobs.length };
    }),

  createDispute: publicProcedure
    .input(
      z.object({
        jobId: z.string(),
        userId: z.string(),
        reason: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      await initDatabase();

      const { disputes } = await import("../../db/schema");

      const id = generateId("dispute");
      const [created] = await db
        .insert(disputes)
        .values({
          id,
          jobId: input.jobId,
          openedByUserId: input.userId,
          status: "open",
          adminNotes: input.reason,
        })
        .returning();

      console.log("[Jobs] Dispute created:", created.id, "for job:", input.jobId);

      return {
        id: created.id,
        jobId: created.jobId,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
      };
    }),
});
