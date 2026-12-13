import * as z from "zod";
import { createTRPCRouter, publicProcedure } from "../create-context";
import { TRPCError } from "@trpc/server";
import { db, initDatabase, withDbRetry } from "../../db";
import { users, passwordResetTokens, securityLogs } from "../../db/schema";
import { eq, and, desc } from "drizzle-orm";
import { hashPassword, verifyPassword, isPasswordHashed, generateSecureToken, generateResetCode, maskEmail } from "../../utils/crypto";
import { sendPasswordResetEmail } from "../../utils/email";

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
}

async function logSecurityEvent(
  userId: string | null,
  eventType: string,
  details?: Record<string, unknown>
) {
  try {
    await db.insert(securityLogs).values({
      id: generateId("seclog"),
      userId: userId,
      eventType,
      details: details ? JSON.parse(JSON.stringify(details)) : null,
    });
    console.log(`[Security] ${eventType} for user ${userId ?? "unknown"}`);
  } catch (err) {
    console.error("[Security] Failed to log event:", err);
  }
}

export const authRouter = createTRPCRouter({
  register: publicProcedure
    .input(
      z.object({
        name: z.string().min(1).max(255),
        email: z.string().email().max(255),
        phone: z.string().max(50).optional(),
        password: z.string().min(8).max(128),
        role: z.enum(["customer", "worker", "admin"]),
        acceptedTerms: z.boolean().optional(),
        acceptedPrivacy: z.boolean().optional(),
        specialty: z.string().max(100).optional(),
      })
    )
    .mutation(async ({ input }) => {
      // Registration attempt

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during register:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const sanitizedEmail = input.email.toLowerCase().trim();
      const sanitizedName = input.name.trim().substring(0, 255);

      const existing = await db
        .select()
        .from(users)
        .where(eq(users.email, sanitizedEmail))
        .limit(1);

      if (existing.length > 0) {
        await logSecurityEvent(null, "register_duplicate_email", { email: sanitizedEmail });
        throw new TRPCError({
          code: "CONFLICT",
          message: "An account with this email already exists.",
        });
      }

      const hashedPassword = await hashPassword(input.password);
      const id = generateId(input.role);

      const insertValues: Record<string, unknown> = {
        id,
        name: sanitizedName,
        email: sanitizedEmail,
        phone: input.phone?.trim() ?? "",
        role: input.role,
        password: hashedPassword,
        acceptedTerms: input.acceptedTerms ?? false,
        acceptedPrivacy: input.acceptedPrivacy ?? false,
      };

      if (input.specialty) {
        insertValues.specialty = input.specialty.trim();
      }

      const [newUser] = await db
        .insert(users)
        .values(insertValues as any)
        .returning();

      await logSecurityEvent(newUser.id, "user_registered", { role: input.role });
      // User registered successfully

      return {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone ?? "",
        role: newUser.role,
      };
    }),

  login: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(1).max(128),
        role: z.enum(["customer", "worker", "admin"]),
      })
    )
    .mutation(async ({ input }) => {
      // Login attempt

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during login:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const sanitizedEmail = input.email.toLowerCase().trim();

      try {
        let [user] = await withDbRetry(
          () =>
            db
              .select()
              .from(users)
              .where(
                and(
                  eq(users.email, sanitizedEmail),
                  eq(users.role, input.role)
                )
              )
              .limit(1),
          { label: "login.findByEmailAndRole" }
        );

        if (!user) {
          const [userByEmail] = await withDbRetry(
            () =>
              db
                .select()
                .from(users)
                .where(eq(users.email, sanitizedEmail))
                .limit(1),
            { label: "login.findByEmail" }
          );

          if (userByEmail) {
            // User found with different role — auto-updating
            user = userByEmail;
          } else {
            await logSecurityEvent(null, "login_failed_no_user", { email: sanitizedEmail, role: input.role });
            // No user found
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "No account found with this email. Please register first.",
            });
          }
        }

        if (user.status === "suspended") {
          await logSecurityEvent(user.id, "login_failed_suspended");
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Your account has been suspended. Please contact support.",
          });
        }

        const passwordValid = await verifyPassword(input.password, user.password);

        if (!passwordValid) {
          await logSecurityEvent(user.id, "login_failed_wrong_password");
          // Password mismatch
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "Incorrect password. Please try again.",
          });
        }

        if (!isPasswordHashed(user.password)) {
          // Migrating plaintext password to hashed
          const newHash = await hashPassword(input.password);
          await db.update(users).set({ password: newHash }).where(eq(users.id, user.id));
          await logSecurityEvent(user.id, "password_auto_migrated");
        }

        if (user.role !== input.role) {
          // Updating user role
          await db.update(users).set({ role: input.role }).where(eq(users.id, user.id));
          user = { ...user, role: input.role };
          await logSecurityEvent(user.id, "role_auto_updated", { oldRole: user.role, newRole: input.role });
        }

        await logSecurityEvent(user.id, "login_success");
        // Login success

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone ?? "",
          role: user.role,
          specialty: (user as any).specialty ?? "",
        };
      } catch (err: any) {
        if (err instanceof TRPCError) throw err;
        console.error("Login query error:", err?.message || err);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Login failed due to a server error. Please try again.",
        });
      }
    }),

  forgotPassword: publicProcedure
    .input(
      z.object({
        email: z.string().email(),
      })
    )
    .mutation(async ({ input }) => {
      // Forgot password request

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during forgotPassword:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const sanitizedEmail = input.email.toLowerCase().trim();

      const matchingUsers = await db
        .select()
        .from(users)
        .where(eq(users.email, sanitizedEmail))
        .limit(1);

      if (matchingUsers.length === 0) {
        await logSecurityEvent(null, "forgot_password_no_user", { email: sanitizedEmail });
        return {
          success: true,
          message: "If an account with that email exists, a reset code has been sent.",
          maskedEmail: maskEmail(sanitizedEmail),
        };
      }

      const user = matchingUsers[0];
      const token = generateSecureToken();
      const code = generateResetCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

      await db.insert(passwordResetTokens).values({
        id: generateId("reset"),
        userId: user.id,
        email: sanitizedEmail,
        token,
        code,
        used: false,
        expiresAt,
      });

      await logSecurityEvent(user.id, "password_reset_requested");

      // Reset code generated

      const emailSent = await sendPasswordResetEmail(sanitizedEmail, code, user.name);

      if (!emailSent) {
        console.error(`[Password Reset] Failed to send email to ${sanitizedEmail}`);
        await logSecurityEvent(user.id, "password_reset_email_failed");
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to send reset email. Please try again later.",
        });
      }

      // Reset email sent

      return {
        success: true,
        message: "If an account with that email exists, a reset code has been sent.",
        maskedEmail: maskEmail(sanitizedEmail),
        resetToken: token,
      };
    }),

  verifyResetCode: publicProcedure
    .input(
      z.object({
        token: z.string(),
        code: z.string().length(6),
      })
    )
    .mutation(async ({ input }) => {
      // Verify reset code

      try {
        await initDatabase();
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [resetRecord] = await db
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.token, input.token),
            eq(passwordResetTokens.code, input.code),
            eq(passwordResetTokens.used, false)
          )
        )
        .limit(1);

      if (!resetRecord) {
        await logSecurityEvent(null, "reset_code_invalid");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid or expired reset code. Please request a new one.",
        });
      }

      if (new Date() > resetRecord.expiresAt) {
        await logSecurityEvent(resetRecord.userId, "reset_code_expired");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Reset code has expired. Please request a new one.",
        });
      }

      await logSecurityEvent(resetRecord.userId, "reset_code_verified");

      return {
        valid: true,
        userId: resetRecord.userId,
      };
    }),

  resetPassword: publicProcedure
    .input(
      z.object({
        token: z.string(),
        code: z.string().length(6),
        newPassword: z.string().min(8).max(128),
      })
    )
    .mutation(async ({ input }) => {
      // Reset password

      try {
        await initDatabase();
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [resetRecord] = await db
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.token, input.token),
            eq(passwordResetTokens.code, input.code),
            eq(passwordResetTokens.used, false)
          )
        )
        .limit(1);

      if (!resetRecord) {
        await logSecurityEvent(null, "reset_password_invalid_token");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid or expired reset token. Please request a new reset.",
        });
      }

      if (new Date() > resetRecord.expiresAt) {
        await logSecurityEvent(resetRecord.userId, "reset_password_token_expired");
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Reset token has expired. Please request a new reset.",
        });
      }

      const hashedPassword = await hashPassword(input.newPassword);

      await db
        .update(users)
        .set({ password: hashedPassword })
        .where(eq(users.id, resetRecord.userId));

      await db
        .update(passwordResetTokens)
        .set({ used: true })
        .where(eq(passwordResetTokens.id, resetRecord.id));

      await logSecurityEvent(resetRecord.userId, "password_reset_success");
      // Password reset successful

      return {
        success: true,
        message: "Password has been reset successfully. You can now log in with your new password.",
      };
    }),

  changePassword: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8).max(128),
      })
    )
    .mutation(async ({ input }) => {
      // Change password

      try {
        await initDatabase();
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!user) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found.",
        });
      }

      const isCurrentValid = await verifyPassword(input.currentPassword, user.password);
      if (!isCurrentValid) {
        await logSecurityEvent(user.id, "change_password_wrong_current");
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "Current password is incorrect.",
        });
      }

      const hashedPassword = await hashPassword(input.newPassword);
      await db.update(users).set({ password: hashedPassword }).where(eq(users.id, user.id));

      await logSecurityEvent(user.id, "password_changed");
      // Password changed

      return {
        success: true,
        message: "Password changed successfully.",
      };
    }),

  updateProfile: publicProcedure
    .input(
      z.object({
        id: z.string(),
        name: z.string().max(255).optional(),
        email: z.string().email().max(255).optional(),
        phone: z.string().max(50).optional(),
        avatar: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      // Update profile

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during profile update:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.id))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found.",
        });
      }

      const updateData: Record<string, string | null> = {};
      if (input.name) updateData.name = input.name.trim();
      if (input.email) updateData.email = input.email.toLowerCase().trim();
      if (input.phone !== undefined) updateData.phone = input.phone.trim();
      if (input.avatar !== undefined) updateData.avatar = input.avatar;

      const [updated] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, input.id))
        .returning();

      await logSecurityEvent(input.id, "profile_updated");
      // Profile updated

      return {
        id: updated.id,
        name: updated.name,
        email: updated.email,
        phone: updated.phone ?? "",
        role: updated.role,
        avatar: updated.avatar ?? "",
      };
    }),

  setAvailability: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        available: z.boolean(),
      })
    )
    .mutation(async ({ input }) => {
      // Set availability

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during setAvailability:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found.",
        });
      }

      if (existing.role !== "worker") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only workers can set availability.",
        });
      }

      const [updated] = await db
        .update(users)
        .set({ availableForJobs: input.available })
        .where(eq(users.id, input.userId))
        .returning();

      // Availability updated

      return {
        id: updated.id,
        availableForJobs: updated.availableForJobs,
      };
    }),

  getAvailability: publicProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ input }) => {
      // Get availability

      try {
        await initDatabase();
      } catch (initErr) {
        console.error("DB init failed during getAvailability:", initErr);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed. Please try again later.",
        });
      }

      const [existing] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "User not found.",
        });
      }

      return {
        availableForJobs: existing.availableForJobs ?? true,
      };
    }),

  getSecurityLogs: publicProcedure
    .input(
      z.object({
        adminUserId: z.string(),
        limit: z.number().min(1).max(100).optional(),
        eventType: z.string().optional(),
      })
    )
    .query(async ({ input }) => {
      try {
        await initDatabase();
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Database connection failed.",
        });
      }

      const [admin] = await db
        .select()
        .from(users)
        .where(eq(users.id, input.adminUserId))
        .limit(1);

      if (!admin || admin.role !== "admin") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Admin access required.",
        });
      }

      let results;
      const lim = input.limit ?? 50;

      if (input.eventType) {
        results = await db
          .select()
          .from(securityLogs)
          .where(eq(securityLogs.eventType, input.eventType))
          .orderBy(desc(securityLogs.createdAt))
          .limit(lim);
      } else {
        results = await db
          .select()
          .from(securityLogs)
          .orderBy(desc(securityLogs.createdAt))
          .limit(lim);
      }

      return results.map((log) => ({
        id: log.id,
        userId: log.userId,
        eventType: log.eventType,
        ipAddress: log.ipAddress,
        details: log.details as Record<string, unknown> | null,
        createdAt: log.createdAt.toISOString(),
      }));
    }),
});
