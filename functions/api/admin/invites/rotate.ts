import type { Env } from "../../../../server/lib/auth";
import { guard, HttpError, json, readJson } from "../../../../server/lib/http";
import {
  generateInviteCode,
  hashInviteCode,
  inviteHint,
  INVITE_COLUMNS,
  toInvite,
  type InviteRow,
} from "../../../../server/lib/invites";
import { validateInviteId } from "../../../../server/lib/validate";

/** Gives an invite a new code. Its label, limits, use count and members are kept. */
export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  const id = validateInviteId(await readJson(request));
  const code = generateInviteCode();
  const row = await env.DB.prepare(`UPDATE invites SET code_hash = ?, hint = ? WHERE id = ? RETURNING ${INVITE_COLUMNS}`)
    .bind(await hashInviteCode(code), inviteHint(code), id)
    .first<InviteRow>();
  if (!row) throw new HttpError(404, "Invite not found");

  const { results } = await env.DB.prepare("SELECT email, created_at FROM users WHERE invite_id = ? ORDER BY created_at")
    .bind(row.id)
    .all<{ email: string; created_at: number }>();
  // As at creation, the only time the new code leaves the server.
  const members = results.map((m) => ({ email: m.email, joinedAt: m.created_at }));
  return json({ code, invite: toInvite(row, Date.now(), members) }, 201);
});
