import { createTRPCRouter } from "./create-context";
import { authRouter } from "./routes/auth";
import { adminRouter } from "./routes/admin";
import { financeRouter } from "./routes/finance";
import { jobsRouter } from "./routes/jobs";
import { customerFinanceRouter } from "./routes/customer-finance";
import { notificationsRouter } from "./routes/notifications";
import { documentsRouter } from "./routes/documents";
import { reviewsRouter } from "./routes/reviews";
import { quoteRequestsRouter } from "./routes/quote-requests";

export const appRouter = createTRPCRouter({
  auth: authRouter,
  admin: adminRouter,
  finance: financeRouter,
  jobs: jobsRouter,
  customerFinance: customerFinanceRouter,
  notifications: notificationsRouter,
  documents: documentsRouter,
  reviews: reviewsRouter,
  quoteRequests: quoteRequestsRouter,
});

export type AppRouter = typeof appRouter;
