import type { Env } from "../../../../server/lib/auth";
import { guard, HttpError, json, readJson } from "../../../../server/lib/http";
import { INVITE_COLUMNS, toInvite, type InviteRow } from "../../../../server/lib/invites";
import { validateInvitePatch } from "../../../../server/lib/validate";

const DAY_MS = 24 * 60 * 60 * 1000;

export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  const patch = validateInvitePatch(await readJson(request));
  const now = Date.now();

  // Column names are fixed strings; only the values come from the request, and they are bound.
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  if (patch.label !== undefined) {
    sets.push("label = ?");
    values.push(patch.label);
  }
  if (patch.maxUses !== undefined) {
    sets.push("max_uses = ?");
    values.push(patch.maxUses);
  }
  if (patch.expiresInDays !== undefined) {
    sets.push("expires_at = ?");
    values.push(patch.expiresInDays === null ? null : now + patch.expiresInDays * DAY_MS);
  }
  if (patch.revoked !== undefined) {
    sets.push("revoked_at = ?");
    values.push(patch.revoked ? now : null);
  }

  const row = await env.DB.prepare(`UPDATE invites SET ${sets.join(", ")} WHERE id = ? RETURNING ${INVITE_COLUMNS}`)
    .bind(...values, patch.id)
    .first<InviteRow>();
  if (!row) throw new HttpError(404, "Invite not found");

  const { results } = await env.DB.prepare("SELECT email, created_at FROM users WHERE invite_id = ? ORDER BY created_at")
    .bind(row.id)
    .all<{ email: string; created_at: number }>();
  return json({ invite: toInvite(row, now, results.map((m) => ({ email: m.email, joinedAt: m.created_at }))) });
});
