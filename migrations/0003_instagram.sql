CREATE TABLE instagram_connection (
  commerce_id TEXT PRIMARY KEY REFERENCES commerce(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0,
  account_id TEXT,
  username TEXT,
  ciphertext TEXT,
  key_version TEXT,
  issued_at INTEGER,
  expires_at INTEGER
);

CREATE TABLE instagram_state (
  digest TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  environment TEXT NOT NULL,
  version INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed_at INTEGER
);
CREATE INDEX instagram_state_expiry ON instagram_state(expires_at);
CREATE INDEX instagram_state_commerce ON instagram_state(commerce_id);

CREATE TABLE instagram_intent (
  id TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  session_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  account_id TEXT NOT NULL,
  username TEXT NOT NULL,
  image_url TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','preparing','dispatching','unknown','published','failed','cancelled')),
  container_id TEXT,
  media_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  confirmed_at INTEGER
);
CREATE INDEX instagram_intent_commerce ON instagram_intent(commerce_id, created_at);
CREATE UNIQUE INDEX instagram_intent_pending ON instagram_intent(commerce_id, account_id, image_url)
  WHERE status IN ('preparing','dispatching','unknown');
