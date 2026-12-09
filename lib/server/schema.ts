/**
 * The app's tables. Idempotent: run on every cold start, so a fresh database sets itself up.
 * People who have no login (contacts) live in `users` too, with `owner_id` set to whoever added them,
 * so payers, splits and members always reference one table.
 */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id               TEXT PRIMARY KEY,
  name             TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  email            TEXT NOT NULL,
  phone            TEXT,
  default_currency TEXT NOT NULL DEFAULT 'INR',
  password_hash    TEXT,
  salt             TEXT,
  is_demo          BOOLEAN NOT NULL DEFAULT FALSE,
  owner_id         TEXT REFERENCES users(id) ON DELETE CASCADE,  -- set: a contact without a login
  deleted          BOOLEAN NOT NULL DEFAULT FALSE,
  activity_cleared_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_users_login_email ON users (lower(email)) WHERE owner_id IS NULL AND NOT deleted;
CREATE INDEX IF NOT EXISTS ix_users_owner ON users (owner_id);

CREATE TABLE IF NOT EXISTS friendships (
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  friend_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, friend_id),
  CHECK (user_id <> friend_id)
);

CREATE TABLE IF NOT EXISTS groups (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  type       TEXT NOT NULL CHECK (type IN ('Trip','Home','Event','Other')),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS group_members (
  group_id  TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_group_members_user ON group_members (user_id);

CREATE TABLE IF NOT EXISTS expenses (
  id                  TEXT PRIMARY KEY,
  description         TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 120),
  amount              NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency            TEXT NOT NULL,
  category            TEXT NOT NULL,
  paid_by             TEXT NOT NULL REFERENCES users(id),
  split_method        TEXT NOT NULL CHECK (split_method IN ('equal','exact','percentage','shares')),
  group_id            TEXT REFERENCES groups(id) ON DELETE CASCADE,
  is_recurring        BOOLEAN NOT NULL DEFAULT FALSE,
  recurring_frequency TEXT,
  notes               TEXT,
  date                TIMESTAMPTZ NOT NULL,
  created_by          TEXT NOT NULL REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_expenses_group ON expenses (group_id);
CREATE INDEX IF NOT EXISTS ix_expenses_paid_by ON expenses (paid_by);

CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id),
  amount     NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  percentage NUMERIC(6,2),
  shares     INT,
  PRIMARY KEY (expense_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_splits_user ON expense_splits (user_id);

CREATE TABLE IF NOT EXISTS settlements (
  id         TEXT PRIMARY KEY,
  from_user  TEXT NOT NULL REFERENCES users(id),
  to_user    TEXT NOT NULL REFERENCES users(id),
  amount     NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency   TEXT NOT NULL,
  method     TEXT NOT NULL,
  group_id   TEXT REFERENCES groups(id) ON DELETE CASCADE,
  notes      TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_user <> to_user)
);
CREATE INDEX IF NOT EXISTS ix_settlements_from ON settlements (from_user);
CREATE INDEX IF NOT EXISTS ix_settlements_to ON settlements (to_user);
CREATE INDEX IF NOT EXISTS ix_settlements_group ON settlements (group_id);

-- One row per event. audience lists who may see it (the people it involves).
CREATE TABLE IF NOT EXISTS activities (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  description TEXT NOT NULL,
  expense_id  TEXT,
  group_id    TEXT,
  friend_id   TEXT,
  amount      NUMERIC(12,2),
  currency    TEXT,
  audience    TEXT[] NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_activities_audience ON activities USING GIN (audience);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'info',
  read       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_notifications_user ON notifications (user_id, created_at DESC);
`;
