-- Admin access no longer belongs to a user account. There is one admin credential (a password plus an
-- authenticator key), written only by `npm run admin -- setup-admin`. The key has to be stored readable to
-- compute codes; anyone who can read this database already controls the whole deployment.
CREATE TABLE IF NOT EXISTS admin_credential (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  password_hash TEXT NOT NULL,
  totp_secret TEXT NOT NULL,
  -- Newest authenticator time step already accepted, so a code works only once.
  last_totp_step INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

-- Short-lived unlocks. Only the SHA-256 of a token is stored.
CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
