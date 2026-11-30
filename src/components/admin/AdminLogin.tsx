import { useState } from "react";
import { unlockAdmin } from "../../lib/admin";
import { ApiError } from "../../lib/api";
import { inputCls, labelCls, primaryBtn } from "./InviteFields";

export default function AdminLogin() {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      // On success this form unmounts.
      await unlockAdmin(password, code);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Cannot reach the server");
      setCode("");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h2 className="text-base font-bold text-fg">Admin sign-in</h2>
      <p className="text-xs text-fg-muted">Stays unlocked for 15 minutes, or until this page is closed.</p>
      {/* Gives password managers a separate entry, so they do not overwrite the saved account password. */}
      <input type="text" name="username" autoComplete="username" value="cashbook-admin" readOnly hidden />
      <div>
        <label htmlFor="admin-password" className={labelCls}>
          Admin password
        </label>
        <input
          id="admin-password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputCls}
        />
      </div>
      <div>
        <label htmlFor="admin-code" className={labelCls}>
          Authenticator code
        </label>
        <input
          id="admin-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          required
          maxLength={7}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`tabular ${inputCls}`}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-out">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy} className={primaryBtn}>
        {busy ? "Checking..." : "Unlock"}
      </button>
    </form>
  );
}
