import { pgTable, text, timestamp, varchar, jsonb, numeric, boolean, integer } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 50 }).default(""),
  role: varchar("role", { length: 20 }).notNull(),
  password: text("password").notNull(),
  status: varchar("status", { length: 20 }).default("active").notNull(),
  avatar: text("avatar"),
  availableForJobs: boolean("available_for_jobs").default(true).notNull(),
  acceptedTerms: boolean("accepted_terms").default(false).notNull(),
  acceptedPrivacy: boolean("accepted_privacy").default(false).notNull(),
  specialty: varchar("specialty", { length: 100 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  actorUserId: text("actor_user_id").notNull(),
  targetType: varchar("target_type", { length: 50 }).notNull(),
  targetId: text("target_id").notNull(),
  actionType: varchar("action_type", { length: 100 }).notNull(),
  oldValue: jsonb("old_value"),
  newValue: jsonb("new_value"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const disputes = pgTable("disputes", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull(),
  openedByUserId: text("opened_by_user_id").notNull(),
  status: varchar("status", { length: 20 }).default("open").notNull(),
  adminNotes: text("admin_notes"),
  resolutionNote: text("resolution_note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  resolvedAt: timestamp("resolved_at"),
});

export const quotes = pgTable("quotes", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull(),
  customerId: text("customer_id"),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  depositPercent: numeric("deposit_percent", { precision: 5, scale: 2 }).default("30"),
  depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  description: text("description"),
  sentToCustomer: varchar("sent_to_customer", { length: 5 }).default("false"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const invoices = pgTable("invoices", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull(),
  quoteId: text("quote_id"),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  status: varchar("status", { length: 20 }).default("draft").notNull(),
  dueDate: timestamp("due_date"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const jobs = pgTable("jobs", {
  id: text("id").primaryKey(),
  customerId: text("customer_id"),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  customerEmail: varchar("customer_email", { length: 255 }),
  customerPhone: varchar("customer_phone", { length: 50 }),
  service: varchar("service", { length: 255 }).notNull(),
  description: text("description").notNull(),
  status: varchar("status", { length: 30 }).default("pending").notNull(),
  date: varchar("date", { length: 50 }).notNull(),
  time: varchar("time", { length: 50 }).notNull(),
  address: text("address").notNull(),
  workerId: text("worker_id").notNull(),
  workerName: varchar("worker_name", { length: 255 }).notNull(),
  priority: varchar("priority", { length: 20 }).default("normal").notNull(),
  estimatedDuration: varchar("estimated_duration", { length: 100 }),
  quotedPrice: varchar("quoted_price", { length: 50 }),
  propertyType: varchar("property_type", { length: 30 }),
  propertyName: varchar("property_name", { length: 255 }),
  accessNotes: text("access_notes"),
  workInstructions: jsonb("work_instructions"),
  notes: text("notes"),
  evidence: jsonb("evidence"),
  completionNotes: text("completion_notes"),
  jobImages: jsonb("job_images"),
  adminCompleted: boolean("admin_completed").default(false),
  assignedAt: timestamp("assigned_at"),
  acceptanceDeadline: timestamp("acceptance_deadline"),
  lastReminderAt: timestamp("last_reminder_at"),
  reminderCount: integer("reminder_count").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  invoiceId: text("invoice_id").notNull(),
  jobId: text("job_id"),
  quoteId: text("quote_id"),
  customerId: text("customer_id"),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  method: varchar("method", { length: 50 }).notNull(),
  paymentType: varchar("payment_type", { length: 30 }).default("full"),
  status: varchar("status", { length: 20 }).default("completed").notNull(),
  notes: text("notes"),
  cardLast4: varchar("card_last4", { length: 4 }),
  stripeSessionId: varchar("stripe_session_id", { length: 255 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  title: varchar("title", { length: 255 }).notNull(),
  message: text("message").notNull(),
  type: varchar("type", { length: 30 }).default("info").notNull(),
  relatedId: text("related_id"),
  relatedType: varchar("related_type", { length: 30 }),
  read: boolean("read").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const documents = pgTable("documents", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 50 }).notNull(),
  description: text("description"),
  expiryDate: varchar("expiry_date", { length: 50 }),
  imageData: text("image_data"),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const reviews = pgTable("reviews", {
  id: text("id").primaryKey(),
  jobId: text("job_id").notNull(),
  customerId: text("customer_id").notNull(),
  workerId: text("worker_id").notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  token: text("token").notNull(),
  code: varchar("code", { length: 10 }).notNull(),
  used: boolean("used").default(false).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const securityLogs = pgTable("security_logs", {
  id: text("id").primaryKey(),
  userId: text("user_id"),
  eventType: varchar("event_type", { length: 50 }).notNull(),
  ipAddress: varchar("ip_address", { length: 100 }),
  userAgent: text("user_agent"),
  details: jsonb("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const quoteRequests = pgTable("quote_requests", {
  id: text("id").primaryKey(),
  referenceNumber: varchar("reference_number", { length: 20 }),
  customerId: text("customer_id").notNull(),
  customerName: varchar("customer_name", { length: 255 }).notNull(),
  customerEmail: varchar("customer_email", { length: 255 }),
  customerPhone: varchar("customer_phone", { length: 50 }),
  service: varchar("service", { length: 255 }).notNull(),
  description: text("description").notNull(),
  address: text("address"),
  preferredDate: varchar("preferred_date", { length: 50 }),
  status: varchar("status", { length: 20 }).default("pending").notNull(),
  adminNotes: text("admin_notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
