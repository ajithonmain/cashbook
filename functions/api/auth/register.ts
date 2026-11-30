import { createSession, type Env } from "../../../server/lib/auth";
import { hashPassword, safeEqualStrings } from "../../../server/lib/crypto";
import { clientIp, guard, HttpError, json, readJson } from "../../../server/lib/http";
import { hashInviteCode, hasUsableInvite, isUsableInvite, USABLE_INVITE_SQL } from "../../../server/lib/invites";
import { isLimited, recordAttempt } from "../../../server/lib/ratelimit";
import { validateDeviceName, validateEmail, validatePassword } from "../../../server/lib/validate";

// One message for unknown, expired, revoked and used-up codes, so guessing reveals nothing about a code.
const INVALID_INVITE = "Invalid invite code";

async function matchesSecretCode(secret: string | undefined, supplied: string): Promise<boolean> {
  let matched = false;
  for (const code of (secret ?? "").split(",")) {
    const active = code.trim();
    if (active && (await safeEqualStrings(supplied, active))) matched = true;
  }
  return matched;
}

export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  const ipKey = `register:${clientIp(request)}`;
  if (await isLimited(env.DB, ipKey, 10, 60 * 60 * 1000)) {
    throw new HttpError(429, "Too many attempts. Try again later.");
  }

  const body = await readJson<Record<string, unknown>>(request);
  const email = validateEmail(body.email);
  const password = validatePassword(body.password);
  const deviceName = validateDeviceName(body.deviceName);

  // Set only when registration depends on an admin-managed invite, which then has to be consumed.
  let inviteHash: string | null = null;
  if (env.ALLOW_SIGNUP !== "true") {
    const supplied = typeof body.inviteCode === "string" ? body.inviteCode.trim().slice(0, 128) : "";
    if (!(await matchesSecretCode(env.INVITE_CODE, supplied))) {
      const hash = await hashInviteCode(supplied);
      if (!(await isUsableInvite(env.DB, hash))) {
        if (!env.INVITE_CODE && !(await hasUsableInvite(env.DB))) {
          throw new HttpError(403, "Registration is closed on this server");
        }
        await recordAttempt(env.DB, ipKey);
        throw new HttpError(403, INVALID_INVITE);
      }
      inviteHash = hash;
    }
  }
  await recordAttempt(env.DB, ipKey);

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const now = Date.now();
  try {
    if (inviteHash === null) {
      await env.DB.prepare("INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)")
        .bind(userId, email, passwordHash, now)
        .run();
    } else {
      // One transaction, re-checking the invite inside it: concurrent sign-ups cannot exceed max_uses, and a
      // duplicate email rolls back without consuming a use.
      const [created] = await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO users (id, email, password_hash, created_at, invite_id)
           SELECT ?, ?, ?, ?, id FROM invites WHERE code_hash = ? AND ${USABLE_INVITE_SQL}`
        ).bind(userId, email, passwordHash, now, inviteHash, now),
        env.DB.prepare("UPDATE invites SET uses = uses + 1 WHERE id = (SELECT invite_id FROM users WHERE id = ?)").bind(
          userId
        ),
      ]);
      if (created.meta.changes === 0) throw new HttpError(403, INVALID_INVITE);
    }
  } catch (e) {
    if (String(e).includes("UNIQUE")) throw new HttpError(409, "An account with this email already exists");
    throw e;
  }

  const { token } = await createSession(env.DB, userId, deviceName);
  return json({ token, user: { id: userId, email } }, 201);
});
