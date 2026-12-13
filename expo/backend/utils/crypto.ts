import crypto from "crypto";

const ITERATIONS = 100000;
const KEY_LENGTH = 64;
const DIGEST = "sha512";
const SALT_LENGTH = 32;

function pbkdf2Async(password: string, salt: string, iterations: number = ITERATIONS): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, iterations, KEY_LENGTH, DIGEST, (err: Error | null, derivedKey: Buffer) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_LENGTH).toString("hex");
  const hash = await pbkdf2Async(password, salt);
  return `pbkdf2:${ITERATIONS}:${salt}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  console.log("[Crypto] verifyPassword called, hash format:", storedHash ? storedHash.substring(0, 20) + "..." : "EMPTY");

  if (!storedHash) {
    console.error("[Crypto] Stored hash is empty or undefined");
    return false;
  }

  if (!storedHash.startsWith("pbkdf2:")) {
    console.log("[Crypto] Plain text password comparison (legacy)");
    return password === storedHash;
  }

  const parts = storedHash.split(":");
  if (parts.length !== 4) {
    console.error("[Crypto] Invalid hash format, parts:", parts.length);
    return false;
  }

  const iterations = parseInt(parts[1], 10);
  const salt = parts[2];
  const originalHash = parts[3];

  try {
    const derivedKey = await pbkdf2Async(password, salt, iterations);
    const a = Buffer.from(originalHash, "hex");
    const b = derivedKey;
    if (a.length !== b.length) {
      console.log("[Crypto] Hash length mismatch");
      return false;
    }
    return crypto.timingSafeEqual(a, b);
  } catch (err) {
    console.error("[Crypto] verifyPassword error:", err);
    return false;
  }
}

export function isPasswordHashed(stored: string): boolean {
  return stored.startsWith("pbkdf2:");
}

export function generateSecureToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function generateResetCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return num.toString();
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***@***";
  const visible = local.length <= 2 ? local[0] : local.substring(0, 2);
  return `${visible}${"*".repeat(Math.max(local.length - 2, 1))}@${domain}`;
}
