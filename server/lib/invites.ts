import { sha256Hex } from "./crypto";

// Crockford base32: no I, L, O or U, so a code survives being read aloud or retyped.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 12;

export type InviteStatus = "active" | "used" | "expired" | "revoked";

export interface InviteRow {
  id: string;
  hint: string;
  label: string;
  max_uses: number | null;
  uses: number;
  expires_at: number | null;
  revoked_at: number | null;
  created_at: number;
}

export const INVITE_COLUMNS = "id, hint, label, max_uses, uses, expires_at, revoked_at, created_at";

/** SQL twin of `inviteStatus(...) === "active"`. Takes one bound parameter: the current time. */
export const USABLE_INVITE_SQL =
  "revoked_at IS NULL AND (expires_at IS NULL OR expires_at > ?) AND (max_uses IS NULL OR uses < max_uses)";

/** 60 random bits formatted XXXX-XXXX-XXXX. */
export function generateInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  // 256 is a multiple of 32, so the modulo is unbiased.
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/** What the admin list shows to tell codes apart. Six of the twelve random characters stay hidden. */
export function inviteHint(code: string): string {
  return `${code.slice(0, 3)}***${code.slice(-3)}`;
}

export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

export function hashInviteCode(code: string): Promise<string> {
  return sha256Hex(normalizeInviteCode(code));
}

export function inviteStatus(row: InviteRow, now: number): InviteStatus {
  if (row.revoked_at !== null) return "revoked";
  if (row.expires_at !== null && row.expires_at <= now) return "expired";
  if (row.max_uses !== null && row.uses >= row.max_uses) return "used";
  return "active";
}

export function toInvite(row: InviteRow, now: number, members: { email: string; joinedAt: number }[] = []) {
  return {
    id: row.id,
    hint: row.hint,
    label: row.label,
    maxUses: row.max_uses,
    uses: row.uses,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    status: inviteStatus(row, now),
    members,
  };
}

// The code can reach production before migration 0004 does; that must read as "no invites", not as a 500.
function missingTable(e: unknown): boolean {
  return String(e).includes("no such table");
}

export async function isUsableInvite(db: D1Database, codeHash: string): Promise<boolean> {
  try {
    const row = await db
      .prepare(`SELECT id FROM invites WHERE code_hash = ? AND ${USABLE_INVITE_SQL}`)
      .bind(codeHash, Date.now())
      .first();
    return row !== null;
  } catch (e) {
    if (missingTable(e)) return false;
    throw e;
  }
}

export async function hasUsableInvite(db: D1Database): Promise<boolean> {
  try {
    const row = await db.prepare(`SELECT id FROM invites WHERE ${USABLE_INVITE_SQL} LIMIT 1`).bind(Date.now()).first();
    return row !== null;
  } catch (e) {
    if (missingTable(e)) return false;
    throw e;
  }
}
