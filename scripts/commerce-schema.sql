CREATE TABLE IF NOT EXISTS commerce (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES user(id),
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  social TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0, 1)),
  suspension_reason TEXT NOT NULL DEFAULT '',
  suspended_at INTEGER,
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
CREATE TABLE IF NOT EXISTS commerce_suspension (
  id TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id),
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL CHECK (action IN ('suspend', 'reactivate')),
  reason TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_suspension_commerce ON commerce_suspension(commerce_id);
CREATE TABLE IF NOT EXISTS commerce_edit (
  id TEXT PRIMARY KEY,
  commerce_id TEXT NOT NULL REFERENCES commerce(id),
  actor_id TEXT NOT NULL REFERENCES user(id),
  fields TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_edit_commerce ON commerce_edit(commerce_id);
CREATE TABLE IF NOT EXISTS commerce_request (
  id TEXT PRIMARY KEY,
  contact_name TEXT NOT NULL,
  commerce_name TEXT NOT NULL,
  email TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  city TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('storefront', 'delivery')),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'resolved', 'discarded')),
  commerce_id TEXT REFERENCES commerce(id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_request_status ON commerce_request(status, created_at);
CREATE TABLE IF NOT EXISTS commerce_request_action (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES commerce_request(id),
  actor_id TEXT NOT NULL REFERENCES user(id),
  action TEXT NOT NULL CHECK (action IN ('discard', 'reopen', 'resolve')),
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS commerce_request_action_request ON commerce_request_action(request_id);
