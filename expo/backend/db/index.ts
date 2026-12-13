import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

function getConnectionString(): string {
  const url = process.env.DATABASE_URL;
  console.log("DATABASE_URL present:", !!url);
  if (!url) {
    console.error("DATABASE_URL environment variable is not set. Available env keys:", Object.keys(process.env).filter(k => k.includes('DATABASE') || k.includes('DB') || k.includes('PG')).join(', '));
    throw new Error("DATABASE_URL environment variable is not set");
  }

  const isNeon = url.includes('neon.tech');
  const isPooled = url.includes('-pooler');

  if (isNeon && !isPooled) {
    // Auto-rewrite Neon direct endpoints to the pooled endpoint for resilience
    // Hostname pattern: ep-<name>.region.aws.neon.tech -> ep-<name>-pooler.region.aws.neon.tech
    const pooled = url.replace(
      /@(ep-[a-z0-9-]+?)(\.[a-z0-9.-]*neon\.tech)/i,
      (_m, host: string, suffix: string) => `@${host}-pooler${suffix}`
    );
    if (pooled !== url) {
      console.log("[DB] Rewrote Neon direct endpoint to POOLED endpoint.");
      return pooled;
    }
    console.warn(
      "[DB] WARNING: DATABASE_URL appears to be a Neon DIRECT endpoint and could not be auto-rewritten. " +
      "Switch to the pooled connection string (hostname should contain '-pooler')."
    );
  } else if (isNeon && isPooled) {
    console.log("[DB] Using Neon POOLED endpoint (good for serverless).");
  }

  return url;
}

/**
 * Detects transient errors that are safe to retry (network blips, pooler
 * connection drops, Neon cold starts, etc.).
 */
function isTransientDbError(err: unknown): boolean {
  if (!err) return false;
  const e = err as { code?: string; message?: string; name?: string };
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  const transientCodes = new Set([
    "CONNECTION_ENDED",
    "CONNECTION_DESTROYED",
    "CONNECTION_CLOSED",
    "CONNECT_TIMEOUT",
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EPIPE",
    "EAI_AGAIN",
    "ENOTFOUND",
    "57P01", // admin_shutdown
    "57P02", // crash_shutdown
    "57P03", // cannot_connect_now
    "08000", // connection_exception
    "08003", // connection_does_not_exist
    "08006", // connection_failure
    "08001",
    "08004",
    "XX000", // internal_error (Neon sometimes returns these on cold start)
  ]);
  if (transientCodes.has(code)) return true;
  return (
    msg.includes("connection") ||
    msg.includes("timeout") ||
    msg.includes("terminated") ||
    msg.includes("socket") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("network")
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Runs a database operation with exponential backoff retry on transient errors.
 * Default: 3 attempts (200ms, 600ms, 1500ms backoff with jitter).
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; label?: string } = {}
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const label = opts.label ?? "db";
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const transient = isTransientDbError(err);
      const willRetry = transient && i < attempts - 1;
      const e = err as { code?: string; message?: string };
      console.warn(
        `[DB][${label}] attempt ${i + 1}/${attempts} failed (transient=${transient}, willRetry=${willRetry}): ${e?.code ?? ""} ${e?.message ?? ""}`
      );
      if (!willRetry) throw err;
      // Reset cached client on transient failure so next attempt reconnects
      try {
        if (client) {
          await client.end({ timeout: 1 }).catch(() => undefined);
        }
      } catch {}
      client = null;
      drizzleDb = null;
      const base = 200 * Math.pow(3, i);
      const jitter = Math.floor(Math.random() * 150);
      await sleep(base + jitter);
    }
  }
  throw lastErr;
}

let client: ReturnType<typeof postgres> | null = null;
let drizzleDb: ReturnType<typeof drizzle> | null = null;

function getClient() {
  if (!client) {
    const connectionString = getConnectionString();
    const isPooled = connectionString.includes('-pooler');
    client = postgres(connectionString, {
      max: isPooled ? 10 : 3,
      idle_timeout: 20,
      connect_timeout: 30,
      max_lifetime: 60 * 30,
      prepare: !isPooled,
      ssl: 'require',
      onnotice: () => undefined,
      connection: {
        application_name: 'rork-backend',
      },
    });
    console.log(`[DB] postgres client initialized (pooled=${isPooled}, max=${isPooled ? 10 : 3}, prepare=${!isPooled})`);
  }
  return client;
}

export function getDb() {
  if (!drizzleDb) {
    drizzleDb = drizzle(getClient(), { schema });
  }
  return drizzleDb;
}

export const db = new Proxy({} as ReturnType<typeof drizzle>, {
  get(_target, prop) {
    const realDb = getDb();
    return (realDb as any)[prop];
  },
});

let dbInitVersion = 0;
const CURRENT_DB_VERSION = 4;

export async function initDatabase() {
  if (dbInitVersion >= CURRENT_DB_VERSION) return;
  await withDbRetry(() => initDatabaseOnce(), { label: "initDatabase", attempts: 3 });
}

async function initDatabaseOnce() {
  if (dbInitVersion >= CURRENT_DB_VERSION) return;
  try {
    console.log("Initializing database...");
    const sql = getClient();
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        phone VARCHAR(50) DEFAULT '',
        role VARCHAR(20) NOT NULL,
        password TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'active' NOT NULL,
        avatar TEXT,
        available_for_jobs BOOLEAN DEFAULT true NOT NULL,
        accepted_terms BOOLEAN DEFAULT false NOT NULL,
        accepted_privacy BOOLEAN DEFAULT false NOT NULL,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'active' NOT NULL`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS available_for_jobs BOOLEAN DEFAULT true NOT NULL`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS accepted_terms BOOLEAN DEFAULT false NOT NULL`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS accepted_privacy BOOLEAN DEFAULT false NOT NULL`;
    await sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS specialty VARCHAR(100)`;

    await sql`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_user_id TEXT NOT NULL,
        target_type VARCHAR(50) NOT NULL,
        target_id TEXT NOT NULL,
        action_type VARCHAR(100) NOT NULL,
        old_value JSONB,
        new_value JSONB,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS disputes (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        opened_by_user_id TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'open' NOT NULL,
        admin_notes TEXT,
        resolution_note TEXT,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        resolved_at TIMESTAMP
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS quotes (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        customer_id TEXT,
        customer_name VARCHAR(255) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        deposit_percent NUMERIC(5,2) DEFAULT 30,
        deposit_amount NUMERIC(12,2),
        status VARCHAR(20) DEFAULT 'pending' NOT NULL,
        description TEXT,
        sent_to_customer VARCHAR(5) DEFAULT 'false',
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS customer_id TEXT`;
    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS deposit_percent NUMERIC(5,2) DEFAULT 30`;
    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(12,2)`;
    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS description TEXT`;
    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS sent_to_customer VARCHAR(5) DEFAULT 'false'`;
    await sql`ALTER TABLE quotes ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW() NOT NULL`;

    await sql`
      CREATE TABLE IF NOT EXISTS invoices (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        quote_id TEXT,
        customer_name VARCHAR(255) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        status VARCHAR(20) DEFAULT 'draft' NOT NULL,
        due_date TIMESTAMP,
        description TEXT,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS jobs (
        id TEXT PRIMARY KEY,
        customer_id TEXT,
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255),
        customer_phone VARCHAR(50),
        service VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        status VARCHAR(30) DEFAULT 'pending' NOT NULL,
        date VARCHAR(50) NOT NULL,
        time VARCHAR(50) NOT NULL,
        address TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        worker_name VARCHAR(255) NOT NULL,
        priority VARCHAR(20) DEFAULT 'normal' NOT NULL,
        estimated_duration VARCHAR(100),
        quoted_price VARCHAR(50),
        property_type VARCHAR(30),
        property_name VARCHAR(255),
        access_notes TEXT,
        work_instructions JSONB,
        notes TEXT,
        evidence JSONB,
        completion_notes TEXT,
        job_images JSONB,
        admin_completed BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS job_images JSONB`;
    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS admin_completed BOOLEAN DEFAULT false`;
    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMP`;
    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS acceptance_deadline TIMESTAMP`;
    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS last_reminder_at TIMESTAMP`;
    await sql`ALTER TABLE jobs ADD COLUMN IF NOT EXISTS reminder_count INTEGER DEFAULT 0`;

    await sql`
      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        invoice_id TEXT NOT NULL,
        job_id TEXT,
        quote_id TEXT,
        customer_id TEXT,
        customer_name VARCHAR(255) NOT NULL,
        amount NUMERIC(12,2) NOT NULL,
        method VARCHAR(50) NOT NULL,
        payment_type VARCHAR(30) DEFAULT 'full',
        status VARCHAR(20) DEFAULT 'completed' NOT NULL,
        notes TEXT,
        card_last4 VARCHAR(4),
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS job_id TEXT`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS quote_id TEXT`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS customer_id TEXT`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_type VARCHAR(30) DEFAULT 'full'`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS card_last4 VARCHAR(4)`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS stripe_session_id VARCHAR(255)`;

    await sql`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(30) DEFAULT 'info' NOT NULL,
        related_id TEXT,
        related_type VARCHAR(30),
        read BOOLEAN DEFAULT false NOT NULL,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        description TEXT,
        expiry_date VARCHAR(50),
        image_data TEXT,
        status VARCHAR(20) DEFAULT 'pending' NOT NULL,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE documents ADD COLUMN IF NOT EXISTS image_data TEXT`;

    await sql`
      CREATE TABLE IF NOT EXISTS reviews (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        customer_id TEXT NOT NULL,
        worker_id TEXT NOT NULL,
        rating INTEGER NOT NULL,
        comment TEXT,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS quote_requests (
        id TEXT PRIMARY KEY,
        reference_number VARCHAR(20),
        customer_id TEXT NOT NULL,
        customer_name VARCHAR(255) NOT NULL,
        customer_email VARCHAR(255),
        customer_phone VARCHAR(50),
        service VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        address TEXT,
        preferred_date VARCHAR(50),
        status VARCHAR(20) DEFAULT 'pending' NOT NULL,
        admin_notes TEXT,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS reference_number VARCHAR(20)`;
    await sql`ALTER TABLE quote_requests ADD COLUMN IF NOT EXISTS admin_notes TEXT`;

    await sql`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        email VARCHAR(255) NOT NULL,
        token TEXT NOT NULL,
        code VARCHAR(10) NOT NULL,
        used BOOLEAN DEFAULT false NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    await sql`
      CREATE TABLE IF NOT EXISTS security_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        event_type VARCHAR(50) NOT NULL,
        ip_address VARCHAR(100),
        user_agent TEXT,
        details JSONB,
        created_at TIMESTAMP DEFAULT NOW() NOT NULL
      )
    `;

    dbInitVersion = CURRENT_DB_VERSION;
    console.log("Database initialized successfully (version", CURRENT_DB_VERSION, ")");
  } catch (error) {
    console.error("Failed to initialize database:", error);
    throw error;
  }
}
