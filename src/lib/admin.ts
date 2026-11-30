import { useSyncExternalStore } from "react";
import { api, ApiError } from "./api";
import { formatDateShort } from "./format";

export type InviteStatus = "active" | "used" | "expired" | "revoked";

export interface Member {
  email: string;
  joinedAt: number;
}

export interface Invite {
  id: string;
  /** Masked code. Invites made before masking hold only the last four characters. */
  hint: string;
  label: string;
  maxUses: number | null;
  uses: number;
  expiresAt: number | null;
  createdAt: number;
  status: InviteStatus;
  members: Member[];
}

export interface InviteList {
  invites: Invite[];
  openSignup: boolean;
  /** Static codes set by `npm run setup`. */
  setupCodes: string[];
  /** Accounts not linked to any listed invite. */
  otherMembers: Member[];
}

export interface InviteInput {
  label: string;
  maxUses: number | null;
  expiresInDays: number | null;
}

export type InvitePatch = Partial<InviteInput> & { revoked?: boolean };

// Held in memory only, so closing or reloading the page locks admin again. The server expires it too.
let adminToken: string | null = null;
const listeners = new Set<() => void>();

function setAdminToken(token: string | null): void {
  adminToken = token;
  listeners.forEach((listener) => listener());
}

export function useAdminUnlocked(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => adminToken !== null
  );
}

export async function unlockAdmin(password: string, code: string): Promise<void> {
  const res = await api<{ token: string }>("/admin/login", { method: "POST", body: { password, code }, auth: false });
  setAdminToken(res.token);
}

export async function lockAdmin(): Promise<void> {
  const token = adminToken;
  if (token === null) return;
  setAdminToken(null);
  // Locked on this device either way; if the server is unreachable the token still expires on its own.
  await api("/admin/logout", { method: "POST", token }).catch(() => undefined);
}

async function adminApi<T>(path: string, options: { method?: "GET" | "POST" | "DELETE"; body?: unknown } = {}): Promise<T> {
  const token = adminToken;
  if (token === null) throw new ApiError(401, "Admin sign-in required");
  try {
    return await api<T>(path, { ...options, token });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401 && adminToken === token) setAdminToken(null);
    throw e;
  }
}

export function listInvites(): Promise<InviteList> {
  return adminApi<InviteList>("/admin/invites");
}

export function createInvite(input: InviteInput): Promise<{ code: string; invite: Invite }> {
  return adminApi("/admin/invites", { method: "POST", body: input });
}

export async function updateInvite(id: string, patch: InvitePatch): Promise<Invite> {
  const res = await adminApi<{ invite: Invite }>("/admin/invites/update", { method: "POST", body: { id, ...patch } });
  return res.invite;
}

/** The invite keeps its limits and members; only the code changes. */
export function rotateInvite(id: string): Promise<{ code: string; invite: Invite }> {
  return adminApi("/admin/invites/rotate", { method: "POST", body: { id } });
}

export async function rotateSetupCode(): Promise<void> {
  await adminApi("/admin/setup-code", { method: "POST" });
}

export async function deleteInvite(id: string): Promise<void> {
  await adminApi(`/admin/invites?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** First and last three characters. Codes too short to keep three hidden show nothing. */
export function maskCode(code: string): string {
  return code.length < 9 ? "***" : `${code.slice(0, 3)}***${code.slice(-3)}`;
}

export function describeHint(hint: string): string {
  return hint.includes("*") ? hint : `***${hint.slice(-3)}`;
}

export function describeUses(invite: Pick<Invite, "uses" | "maxUses">): string {
  if (invite.maxUses === null) return `${invite.uses} joined, no limit`;
  return `${invite.uses} of ${invite.maxUses} used`;
}

export function describeExpiry(expiresAt: number | null, now = Date.now()): string {
  if (expiresAt === null) return "never expires";
  return `${expiresAt <= now ? "expired" : "expires"} ${formatDateShort(expiresAt)}`;
}
