import { useCallback, useEffect, useState } from "react";
import {
  createInvite,
  deleteInvite,
  describeExpiry,
  describeHint,
  describeUses,
  listInvites,
  lockAdmin,
  maskCode,
  rotateInvite,
  rotateSetupCode,
  updateInvite,
  useAdminUnlocked,
  type Invite,
  type InviteList,
  type InvitePatch,
  type InviteStatus,
  type Member,
} from "../../lib/admin";
import { ApiError } from "../../lib/api";
import { formatDateShort } from "../../lib/format";
import { showToast } from "../../lib/toast";
import ConfirmDialog from "../ui/ConfirmDialog";
import { Chevron } from "../ui/ListGroup";
import ToastHost from "../ui/ToastHost";
import UpdateBanner from "../ui/UpdateBanner";
import AdminLogin from "./AdminLogin";
import InviteFields, { KEEP, labelCls, NONE, primaryBtn, secondaryBtn, toApiNumber } from "./InviteFields";

type View = { name: "list" } | { name: "setup" } | { name: "new" } | { name: "created"; code: string; invite: Invite } | { name: "edit"; id: string };

const STATUS_LABEL: Record<InviteStatus, string> = {
  active: "Active",
  used: "Used up",
  expired: "Expired",
  revoked: "Revoked",
};

function errorText(e: unknown): string {
  return e instanceof ApiError ? e.message : "Cannot reach the server";
}

function title(invite: Invite): string {
  return invite.label || "Unnamed invite";
}

function StatusChip({ status }: { status: InviteStatus }) {
  const tone = status === "active" ? "bg-in/15 text-in" : "bg-fg/10 text-fg-muted";
  return <span className={`flex-none rounded-full px-2 py-0.5 text-[10px] font-bold ${tone}`}>{STATUS_LABEL[status]}</span>;
}

function Heading({ text, onBack }: { text: string; onBack?: () => void }) {
  return (
    <div className="mb-3 flex items-center gap-1">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Back to invites" className="press -ml-3 flex h-11 w-11 flex-none items-center justify-center text-fg">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <h2 className="min-w-0 text-base font-bold text-fg [overflow-wrap:anywhere]">{text}</h2>
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return message ? (
    <p role="alert" className="text-sm text-out">
      {message}
    </p>
  ) : null;
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(done, { variant: "success" });
  } catch {
    showToast("Could not copy. Select the code and copy it.", { variant: "error" });
  }
}

function MemberList({ members }: { members: Member[] }) {
  if (members.length === 0) return <p className="text-sm text-fg-muted">Nobody yet</p>;
  return (
    <ul className="divide-y divide-border/10 overflow-hidden rounded-xl border border-border/10 bg-surface-2">
      {members.map((m) => (
        <li key={m.email} className="px-4 py-2.5">
          <p className="text-sm font-semibold text-fg [overflow-wrap:anywhere]">{m.email}</p>
          <p className="tabular text-xs text-fg-muted">Joined {formatDateShort(m.joinedAt)}</p>
        </li>
      ))}
    </ul>
  );
}

const MAX_ROW_EMAILS = 3;

/** The static setup code and everyone who is not tied to an in-app invite. Read only. */
function SetupView({ data, onBack, onChanged }: { data: InviteList; onBack: () => void; onChanged: () => Promise<void> }) {
  const [shown, setShown] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function replace() {
    setError("");
    setBusy(true);
    try {
      await rotateSetupCode();
      await onChanged();
      setShown(true);
      showToast("New code ready", { variant: "success" });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Heading text={data.setupCodes.length > 0 ? "Setup code" : "Earlier accounts"} onBack={onBack} />
      {data.setupCodes.map((code) => (
        <div key={code} className="space-y-2">
          <p className="tabular select-all rounded-xl border border-border/10 bg-surface-2 px-3 py-3 text-center text-base font-bold text-fg [overflow-wrap:anywhere]">
            {shown ? code : maskCode(code)}
          </p>
          <button type="button" onClick={() => void copy(code, "Code copied")} className={secondaryBtn}>
            Copy code
          </button>
        </div>
      ))}
      {data.setupCodes.length > 0 && (
        <>
          <button type="button" onClick={() => setShown(!shown)} className={secondaryBtn}>
            {shown ? "Hide code" : "Show code"}
          </button>
          {!data.openSignup && (
            <button type="button" disabled={busy} onClick={() => setConfirmReplace(true)} className={secondaryBtn}>
              New code
            </button>
          )}
          <ErrorLine message={error} />
          <p className="text-xs text-fg-muted">
            {data.openSignup
              ? "Open sign-up is on, so no code is needed right now."
              : "No limit and no expiry. It works until you replace it here or run npm run setup."}
          </p>
        </>
      )}
      <div>
        <p className={labelCls}>Accounts without an in-app invite ({data.otherMembers.length})</p>
        <MemberList members={data.otherMembers} />
      </div>
      {confirmReplace && (
        <ConfirmDialog
          title="Replace the setup code?"
          description="The current code stops working at once. Accounts and their books are kept."
          confirmLabel="Replace"
          onCancel={() => setConfirmReplace(false)}
          onConfirm={() => {
            setConfirmReplace(false);
            void replace();
          }}
        />
      )}
    </div>
  );
}

interface ListViewProps {
  data: InviteList;
  onNew: () => void;
  onOpen: (id: string) => void;
  onSetup: () => void;
}

function ListView({ data, onNew, onOpen, onSetup }: ListViewProps) {
  const hasSetup = data.setupCodes.length > 0;
  const named = data.otherMembers.slice(0, MAX_ROW_EMAILS);
  const unnamed = data.otherMembers.length - named.length;
  return (
    <div className="space-y-3">
      <button type="button" onClick={onNew} className={primaryBtn}>
        New invite
      </button>
      {data.openSignup && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-fg-muted">
          Open sign-up is on, so anyone with the address can register without a code.
        </p>
      )}
      {(hasSetup || data.otherMembers.length > 0) && (
        <button
          type="button"
          onClick={onSetup}
          className="press flex w-full items-center gap-3 rounded-xl border border-border/10 bg-surface-2 px-4 py-3 text-left"
        >
          <span className="min-w-0 flex-1">
            {named.map((m) => (
              <span key={m.email} className="block text-sm font-semibold text-fg [overflow-wrap:anywhere]">
                {m.email}
              </span>
            ))}
            {named.length === 0 && <span className="block text-sm font-semibold text-fg">Setup code</span>}
            {unnamed > 0 && <span className="tabular block text-xs text-fg-muted">and {unnamed} more</span>}
            <span className="tabular block text-xs text-fg-muted [overflow-wrap:anywhere]">
              {hasSetup ? `Code ${data.setupCodes.map(maskCode).join(", ")}` : "No setup code"}
            </span>
          </span>
          {hasSetup && !data.openSignup && <StatusChip status="active" />}
          <Chevron />
        </button>
      )}
      {data.invites.length === 0 ? (
        <p className="py-6 text-center text-sm text-fg-muted">No new invites yet</p>
      ) : (
        <ul className="divide-y divide-border/10 overflow-hidden rounded-xl border border-border/10 bg-surface-2">
          {data.invites.map((invite) => (
            <li key={invite.id}>
              <button type="button" onClick={() => onOpen(invite.id)} className="press flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-fg">{title(invite)}</span>
                  <span className="tabular block text-xs text-fg-muted">
                    {describeHint(invite.hint)} · {describeUses(invite)}
                  </span>
                  <span className="tabular block text-xs text-fg-muted">{describeExpiry(invite.expiresAt)}</span>
                </span>
                <StatusChip status={invite.status} />
                <Chevron />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function NewView({ onCreated, onBack }: { onCreated: (code: string, invite: Invite) => void; onBack: () => void }) {
  const [label, setLabel] = useState("");
  const [uses, setUses] = useState("1");
  const [expiry, setExpiry] = useState("7");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await createInvite({ label: label.trim(), maxUses: toApiNumber(uses), expiresInDays: toApiNumber(expiry) });
      onCreated(res.code, res.invite);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Heading text="New invite" onBack={onBack} />
      <InviteFields label={label} uses={uses} expiry={expiry} onLabel={setLabel} onUses={setUses} onExpiry={setExpiry} />
      <ErrorLine message={error} />
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? "Creating..." : "Create invite"}
      </button>
    </form>
  );
}

function CreatedView({ code, invite, onDone }: { code: string; invite: Invite; onDone: () => void }) {
  const message = `Join me on CashBook: ${window.location.origin}\nIn Settings, choose Sign in, then Create an account. Invite code: ${code}`;

  async function share() {
    try {
      await navigator.share({ text: message });
    } catch {
      // User cancelled the share sheet; nothing to do.
    }
  }

  return (
    <div className="space-y-3">
      <Heading text="Invite ready" />
      <p className="tabular select-all rounded-xl border border-border/10 bg-surface-2 px-3 py-4 text-center text-2xl font-bold tracking-wider text-fg">
        {code}
      </p>
      <p className="text-xs text-fg-muted">
        Copy or share it now. It is not shown again. {describeUses(invite)}, {describeExpiry(invite.expiresAt)}.
      </p>
      {typeof navigator.share === "function" && (
        <button type="button" onClick={() => void share()} className={primaryBtn}>
          Share invite
        </button>
      )}
      <button type="button" onClick={() => void copy(code, "Code copied")} className={secondaryBtn}>
        Copy code
      </button>
      <button type="button" onClick={() => void copy(message, "Message copied")} className={secondaryBtn}>
        Copy message with link
      </button>
      <button type="button" onClick={onDone} className="press min-h-11 w-full text-sm font-semibold text-fg">
        Done
      </button>
    </div>
  );
}

interface EditViewProps {
  invite: Invite;
  onChanged: () => Promise<void>;
  onBack: () => void;
  onNewCode: (code: string, invite: Invite) => void;
}

function EditView({ invite, onChanged, onBack, onNewCode }: EditViewProps) {
  const [label, setLabel] = useState(invite.label);
  const [uses, setUses] = useState(invite.maxUses === null ? NONE : String(invite.maxUses));
  const [expiry, setExpiry] = useState(KEEP);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const revoked = invite.status === "revoked";

  async function run(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const patch: InvitePatch = { label: label.trim(), maxUses: toApiNumber(uses) };
    if (expiry !== KEEP) patch.expiresInDays = toApiNumber(expiry);
    void run(async () => {
      await updateInvite(invite.id, patch);
      await onChanged();
      setExpiry(KEEP);
      showToast("Invite saved", { variant: "success" });
    });
  }

  function setRevoked(next: boolean) {
    void run(async () => {
      await updateInvite(invite.id, { revoked: next });
      await onChanged();
      showToast(next ? "Invite revoked" : "Revocation removed", {
        variant: "success",
        actionLabel: next ? "Undo" : undefined,
        onAction: next
          ? () =>
              void updateInvite(invite.id, { revoked: false })
                .then(onChanged)
                .catch((err: unknown) => showToast(errorText(err), { variant: "error" }))
          : undefined,
        durationMs: next ? 6000 : undefined,
      });
    });
  }

  return (
    <div className="space-y-3">
      <Heading text={title(invite)} onBack={onBack} />
      <div className="flex items-center gap-2">
        <StatusChip status={invite.status} />
        <p className="tabular text-xs text-fg-muted">
          {describeHint(invite.hint)} · created {formatDateShort(invite.createdAt)} · {describeUses(invite)} ·{" "}
          {describeExpiry(invite.expiresAt)}
        </p>
      </div>

      <div>
        <p className={labelCls}>Joined with this invite</p>
        <MemberList members={invite.members} />
      </div>

      <form onSubmit={save} className="space-y-3">
        <InviteFields
          label={label}
          uses={uses}
          expiry={expiry}
          canKeepExpiry
          onLabel={setLabel}
          onUses={setUses}
          onExpiry={setExpiry}
        />
        <ErrorLine message={error} />
        <button type="submit" disabled={busy} className={primaryBtn}>
          Save changes
        </button>
      </form>

      {invite.status === "active" && (
        <button type="button" disabled={busy} onClick={() => setConfirmReplace(true)} className={secondaryBtn}>
          New code
        </button>
      )}
      <button type="button" disabled={busy} onClick={() => (revoked ? setRevoked(false) : setConfirmRevoke(true))} className={secondaryBtn}>
        {revoked ? "Reactivate" : "Revoke"}
      </button>
      {invite.status !== "active" && (
        <button type="button" disabled={busy} onClick={() => setConfirmDelete(true)} className="press min-h-11 w-full text-sm font-semibold text-out">
          Delete invite
        </button>
      )}

      {confirmRevoke && (
        <ConfirmDialog
          title="Revoke this invite?"
          description="Nobody can sign up with it until you reactivate it. Accounts that joined with it are kept."
          confirmLabel="Revoke"
          onCancel={() => setConfirmRevoke(false)}
          onConfirm={() => {
            setConfirmRevoke(false);
            setRevoked(true);
          }}
        />
      )}

      {confirmReplace && (
        <ConfirmDialog
          title="Replace this code?"
          description="The current code stops working at once. The label, limits and people who joined are kept."
          confirmLabel="Replace"
          onCancel={() => setConfirmReplace(false)}
          onConfirm={() => {
            setConfirmReplace(false);
            void run(async () => {
              const res = await rotateInvite(invite.id);
              onNewCode(res.code, res.invite);
            });
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this invite?"
          description="It disappears from the list for good. Accounts that joined with it are kept."
          confirmLabel="Delete"
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            void run(async () => {
              await deleteInvite(invite.id);
              onBack();
              showToast("Invite deleted");
            });
          }}
        />
      )}
    </div>
  );
}

/** The whole admin site, served at /admin. The ledger app does not link to it. */
export default function AdminPage() {
  const [view, setView] = useState<View>({ name: "list" });
  const [data, setData] = useState<InviteList | null>(null);
  const [error, setError] = useState("");
  const unlocked = useAdminUnlocked();

  const load = useCallback(async () => {
    try {
      setData(await listInvites());
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (unlocked) {
      void load();
    } else {
      setData(null);
      setError("");
    }
  }, [unlocked, load]);

  // Views share one scrolling page, so a new view must not inherit the previous scroll position.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view.name, unlocked]);

  // Refetch on the way back: someone may have joined while another view was open.
  const toList = () => {
    setView({ name: "list" });
    void load();
  };
  const editing = view.name === "edit" ? data?.invites.find((i) => i.id === view.id) : undefined;

  return (
    <main className="min-h-dvh bg-bg px-4 pb-24 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <div className="mx-auto max-w-md">
        {!unlocked ? (
          <AdminLogin />
        ) : view.name === "new" ? (
          <NewView
            onBack={toList}
            onCreated={(code, invite) => {
              setView({ name: "created", code, invite });
              void load();
            }}
          />
        ) : view.name === "setup" && data ? (
          <SetupView data={data} onBack={toList} onChanged={load} />
        ) : view.name === "created" ? (
          <CreatedView code={view.code} invite={view.invite} onDone={toList} />
        ) : editing ? (
          <EditView
            key={editing.id}
            invite={editing}
            onChanged={load}
            onBack={toList}
            onNewCode={(code, invite) => {
              setView({ name: "created", code, invite });
              void load();
            }}
          />
        ) : (
          <>
            <Heading text="Invites" />
            {error && (
              <div className="mb-3 space-y-2">
                <ErrorLine message={error} />
                <button type="button" onClick={() => void load()} className={secondaryBtn}>
                  Try again
                </button>
              </div>
            )}
            {data ? (
              <ListView
                data={data}
                onNew={() => setView({ name: "new" })}
                onOpen={(id) => setView({ name: "edit", id })}
                onSetup={() => setView({ name: "setup" })}
              />
            ) : (
              !error && <div className="skeleton h-24 rounded-xl" />
            )}
            <button type="button" onClick={() => void lockAdmin()} className="press mt-2 min-h-11 w-full text-sm font-semibold text-fg">
              Lock admin
            </button>
          </>
        )}
        <a href="/" className="press mt-2 flex min-h-11 items-center justify-center text-sm font-semibold text-fg-muted">
          Open CashBook
        </a>
      </div>
      <ToastHost />
      <UpdateBanner />
    </main>
  );
}
