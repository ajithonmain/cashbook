import { api } from "./api";
import { formatDateShort } from "./format";

export type InviteStatus = "active" | "used" | "expired" | "revoked";

export interface Invite {
  id: string;
  /** Last four characters of the code; the full code is only known at creation. */
  hint: string;
  label: string;
  maxUses: number | null;
  uses: number;
  expiresAt: number | null;
  createdAt: number;
  status: InviteStatus;
  members: { email: string; joinedAt: number }[];
}

export interface InviteList {
  invites: Invite[];
  openSignup: boolean;
  secretCodeActive: boolean;
}

export interface InviteInput {
  label: string;
  maxUses: number | null;
  expiresInDays: number | null;
}

export type InvitePatch = Partial<InviteInput> & { revoked?: boolean };

export async function fetchIsAdmin(): Promise<boolean> {
  const res = await api<{ isAdmin?: boolean }>("/auth/me");
  return res.isAdmin === true;
}

export function listInvites(): Promise<InviteList> {
  return api<InviteList>("/admin/invites");
}

export function createInvite(input: InviteInput): Promise<{ code: string; invite: Invite }> {
  return api("/admin/invites", { method: "POST", body: input });
}

export async function updateInvite(id: string, patch: InvitePatch): Promise<Invite> {
  const res = await api<{ invite: Invite }>("/admin/invites/update", { method: "POST", body: { id, ...patch } });
  return res.invite;
}

export async function deleteInvite(id: string): Promise<void> {
  await api(`/admin/invites?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function describeUses(invite: Pick<Invite, "uses" | "maxUses">): string {
  if (invite.maxUses === null) return `${invite.uses} joined, no limit`;
  return `${invite.uses} of ${invite.maxUses} used`;
}

export function describeExpiry(expiresAt: number | null, now = Date.now()): string {
  if (expiresAt === null) return "never expires";
  return `${expiresAt <= now ? "expired" : "expires"} ${formatDateShort(expiresAt)}`;
}
