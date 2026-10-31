CREATE TABLE IF NOT EXISTS commerce (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES user(id),
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  reason TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  write_token TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_owner ON commerce(owner_id);
CREATE TABLE IF NOT EXISTS branch (
  id TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id),
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('storefront', 'delivery')),
  address TEXT NOT NULL,
  whatsapp TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL CHECK (active IN (0, 1)),
  created_at INTEGER NOT NULL,
  CHECK (mode != 'storefront' OR length(trim(address)) > 0)
);
CREATE INDEX IF NOT EXISTS branch_commerce ON branch(commerce_id);
CREATE TABLE IF NOT EXISTS commerce_action (
  id TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id),
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL CHECK (action IN ('approve', 'reject', 'reopen')),
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_action_commerce ON commerce_action(commerce_id);
