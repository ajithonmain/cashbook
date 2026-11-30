import { randomToken, sha256Hex, verifyPassword } from "./crypto";
import { HttpError } from "./http";
import { clearAttempts, isLimited, recordAttempt } from "./ratelimit";
import { matchTotp } from "./totp";

export const ADMIN_SESSION_TTL_MS = 15 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 10;
const CODE_LIMIT = 5;
const WRONG = "Wrong password or code";

/**
 * Counts the attempt before judging it, so a burst of parallel requests cannot all slip under the limit.
 */
async function takeAttempt(db: D1Database, key: string, limit: number): Promise<void> {
  await recordAttempt(db, key);
  if (await isLimited(db, key, limit + 1, WINDOW_MS)) {
    throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  }
}

export async function adminLogin(db: D1Database, password: string, code: string, ip: string): Promise<string> {
  const ipKey = `admin:${ip}`;
  await takeAttempt(db, ipKey, IP_LIMIT);

  const credential = await db
    .prepare("SELECT password_hash, totp_secret FROM admin_credential WHERE id = 1")
    .first<{ password_hash: string; totp_secret: string }>();
  if (!credential) throw new HttpError(403, "Admin is not set up on this server");
  if (!(await verifyPassword(password, credential.password_hash))) throw new HttpError(401, WRONG);

  // One limit for the whole server, reached only with the right password: guessing codes from many addresses
  // does not help, and someone without the password cannot lock the owner out.
  await takeAttempt(db, "admin-code", CODE_LIMIT);
  const step = await matchTotp(credential.totp_secret, code);
  if (step === null) throw new HttpError(401, WRONG);

  const used = await db
    .prepare("UPDATE admin_credential SET last_totp_step = ?1 WHERE id = 1 AND last_totp_step < ?1")
    .bind(step)
    .run();
  if (used.meta.changes !== 1) throw new HttpError(401, "That code was already used. Wait for the next one.");

  await clearAttempts(db, ipKey);
  await clearAttempts(db, "admin-code");

  const token = randomToken(32);
  const now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").bind(now),
    db
      .prepare("INSERT INTO admin_sessions (token_hash, expires_at) VALUES (?, ?)")
      .bind(await sha256Hex(token), now + ADMIN_SESSION_TTL_MS),
  ]);
  return token;
}

async function bearerHash(request: Request): Promise<string> {
  const match = /^Bearer\s+(.+)$/i.exec(request.headers.get("Authorization") ?? "");
  if (!match) throw new HttpError(401, "Admin sign-in required");
  return sha256Hex(match[1].trim());
}

export async function requireAdmin(request: Request, db: D1Database): Promise<void> {
  const row = await db
    .prepare("SELECT 1 AS ok FROM admin_sessions WHERE token_hash = ? AND expires_at > ?")
    .bind(await bearerHash(request), Date.now())
    .first<{ ok: number }>();
  if (!row) throw new HttpError(401, "Admin sign-in required");
}

export async function endAdminSession(request: Request, db: D1Database): Promise<void> {
  await db.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await bearerHash(request)).run();
}
