-- Admin-managed invite codes. Only the SHA-256 of a code is stored; `hint` keeps its last group so the
-- admin can tell invites apart. NULL max_uses means unlimited, NULL expires_at means never.
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  max_uses INTEGER,
  uses INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  revoked_at INTEGER,
  created_at INTEGER NOT NULL
);

-- Which invite an account registered with. NULL for open sign-up, the INVITE_CODE secret, and older accounts.
ALTER TABLE users ADD COLUMN invite_id TEXT;
CREATE INDEX IF NOT EXISTS idx_users_invite ON users(invite_id);

-- Set only by `npm run admin -- make-admin <email>`. No HTTP route may write this column.
ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;
