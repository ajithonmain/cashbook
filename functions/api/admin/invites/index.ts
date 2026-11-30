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
import { activeSetupCodes } from "../../../../server/lib/setupCode";
import { validateNewInvite } from "../../../../server/lib/validate";

const DAY_MS = 24 * 60 * 60 * 1000;

export const onRequestGet: PagesFunction<Env> = guard(async ({ env }) => {
  const [invites, members] = await env.DB.batch([
    env.DB.prepare(`SELECT ${INVITE_COLUMNS} FROM invites ORDER BY created_at DESC LIMIT 500`),
    env.DB.prepare("SELECT invite_id, email, created_at FROM users ORDER BY created_at"),
  ]);

  const joined = new Map<string, { email: string; joinedAt: number }[]>();
  // Accounts older than in-app invites, or created with the setup code, open sign-up or a deleted invite.
  const otherMembers: { email: string; joinedAt: number }[] = [];
  for (const m of members.results as { invite_id: string | null; email: string; created_at: number }[]) {
    const member = { email: m.email, joinedAt: m.created_at };
    if (m.invite_id === null) {
      otherMembers.push(member);
      continue;
    }
    const list = joined.get(m.invite_id) ?? [];
    list.push(member);
    joined.set(m.invite_id, list);
  }

  const now = Date.now();
  return json({
    invites: (invites.results as unknown as InviteRow[]).map((row) => toInvite(row, now, joined.get(row.id))),
    openSignup: env.ALLOW_SIGNUP === "true",
    // The owner's own static codes, shown so they can be shared again. Admin routes only.
    setupCodes: (await activeSetupCodes(env)).codes,
    otherMembers,
  });
});

export const onRequestPost: PagesFunction<Env> = guard(async ({ request, env }) => {
  const input = validateNewInvite(await readJson(request));
  const code = generateInviteCode();
  const now = Date.now();
  const row: InviteRow = {
    id: crypto.randomUUID(),
    hint: inviteHint(code),
    label: input.label,
    max_uses: input.maxUses,
    uses: 0,
    expires_at: input.expiresInDays === null ? null : now + input.expiresInDays * DAY_MS,
    revoked_at: null,
    created_at: now,
  };
  await env.DB.prepare(
    "INSERT INTO invites (id, code_hash, hint, label, max_uses, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
  )
    .bind(row.id, await hashInviteCode(code), row.hint, row.label, row.max_uses, row.expires_at, row.created_at)
    .run();

  // The only time the code leaves the server: just its hash is stored.
  return json({ code, invite: toInvite(row, now) }, 201);
});

/** Permanent. Accounts that registered with the invite are kept. */
export const onRequestDelete: PagesFunction<Env> = guard(async ({ request, env }) => {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new HttpError(400, "id is required");
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET invite_id = NULL WHERE invite_id = ?").bind(id),
    env.DB.prepare("DELETE FROM invites WHERE id = ?").bind(id),
  ]);
  return json({ ok: true });
});
