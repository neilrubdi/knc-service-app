import { initTRPC, TRPCError } from "@trpc/server";
import { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import superjson from "superjson";
import { db, initDatabase } from "../db";
import { users } from "../db/schema";
import { eq } from "drizzle-orm";

export const createContext = async (opts: FetchCreateContextFnOptions) => {
  return {
    req: opts.req,
  };
};

export type Context = Awaited<ReturnType<typeof createContext>>;

const t = initTRPC.context<Context>().create({
  transformer: superjson,
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

export const adminProcedure = t.procedure.use(async ({ ctx, next, getRawInput }) => {
  const rawInput = await getRawInput();
  const input = rawInput as { adminUserId?: string } | undefined;
  if (!input?.adminUserId) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Admin authentication required" });
  }

  await initDatabase();
  const [admin] = await db.select().from(users).where(eq(users.id, input.adminUserId)).limit(1);

  if (!admin || admin.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Admin access only" });
  }

  return next({ ctx: { ...ctx, adminUser: admin } });
});
