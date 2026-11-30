-- Replacement for the static INVITE_CODE secret, written when an admin asks for a new setup code. While this
-- row exists the secret is ignored. Kept readable so the admin can share it again, like the secret it replaces.
CREATE TABLE IF NOT EXISTS setup_code (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  code TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
