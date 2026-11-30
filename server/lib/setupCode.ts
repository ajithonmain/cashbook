import type { Env } from "./auth";
import { safeEqualStrings } from "./crypto";
import { normalizeInviteCode } from "./invites";

export interface SetupCodes {
  codes: string[];
  /** True once an admin has replaced the secret's code from the app. */
  replaced: boolean;
}

async function replacement(db: D1Database): Promise<string | null> {
  try {
    const row = await db.prepare("SELECT code FROM setup_code WHERE id = 1").first<{ code: string }>();
    return row?.code ?? null;
  } catch (e) {
    // Only a missing table (migration not applied yet) may fall back to the secret. Any other failure has to
    // fail the request, or a replaced code could start working again.
    if (String(e).includes("no such table")) return null;
    throw e;
  }
}

/** The static codes accepted right now. */
export async function activeSetupCodes(env: Env): Promise<SetupCodes> {
  const code = await replacement(env.DB);
  if (code !== null) return { codes: [code], replaced: true };
  const codes = (env.INVITE_CODE ?? "").split(",").map((c) => c.trim()).filter(Boolean);
  return { codes, replaced: false };
}

/** Codes from the secret match exactly; generated replacements ignore case, spaces and dashes. */
export async function matchesSetupCode({ codes, replaced }: SetupCodes, supplied: string): Promise<boolean> {
  const form = (value: string) => (replaced ? normalizeInviteCode(value) : value);
  let matched = false;
  for (const code of codes) {
    if (await safeEqualStrings(form(supplied), form(code))) matched = true;
  }
  return matched;
}

export async function saveSetupCode(db: D1Database, code: string): Promise<void> {
  await db
    .prepare(
      `INSERT INTO setup_code (id, code, updated_at) VALUES (1, ?, ?)
       ON CONFLICT (id) DO UPDATE SET code = excluded.code, updated_at = excluded.updated_at`
    )
    .bind(code, Date.now())
    .run();
}
