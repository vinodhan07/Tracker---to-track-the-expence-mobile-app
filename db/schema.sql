-- ============================================================================
-- MyMoney (Personal Money Tracker) — Finalized Neon PostgreSQL Schema
-- ============================================================================
-- Active tables:
--   1. users                     (Verified Email + Password auth & profile)
--   2. categories                (Income & Outgoing categories per user)
--   3. transactions              (Income & Outgoing entries in integer paise)
--   4. pending_items             (Notes: I Owe / They Owe)
--   5. pending_payment_history   (Partial/full settlement audit trail)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Automatic updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1. Users & Verified Auth
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email                    TEXT NOT NULL UNIQUE,
  password_hash            TEXT NOT NULL,
  display_name             TEXT NOT NULL,
  email_verified           BOOLEAN NOT NULL DEFAULT FALSE,
  verification_token_hash  TEXT,
  verification_expires_at  TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Categories (Per-User Default + Custom)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
  id          TEXT NOT NULL,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  icon        TEXT NOT NULL,
  color       TEXT NOT NULL,
  is_default  BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at  TIMESTAMPTZ,
  PRIMARY KEY (user_id, id)
);

CREATE INDEX IF NOT EXISTS idx_categories_user_updated
  ON categories (user_id, updated_at);

DROP TRIGGER IF EXISTS trg_categories_updated_at ON categories;
CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Transactions (Income & Outgoing / Expansion)
--    All amounts stored as integer paise (1 INR = 100 paise)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id                TEXT NOT NULL,
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transaction_type  TEXT NOT NULL CHECK (transaction_type IN ('expense', 'income')),
  amount_paise      BIGINT NOT NULL CHECK (amount_paise > 0),
  title             TEXT NOT NULL,
  category_id       TEXT,
  transaction_date  DATE NOT NULL,
  time              TEXT,
  notes             TEXT,
  person            TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at        TIMESTAMPTZ,
  PRIMARY KEY (user_id, id),
  CONSTRAINT fk_tx_category
    FOREIGN KEY (user_id, category_id)
    REFERENCES categories(user_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_transactions_user_date
  ON transactions (user_id, transaction_date DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_user_updated
  ON transactions (user_id, updated_at);

DROP TRIGGER IF EXISTS trg_transactions_updated_at ON transactions;
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Pending Items (Notes: I Owe / They Owe)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pending_items (
  id                     TEXT NOT NULL,
  user_id                UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  person_name            TEXT NOT NULL,
  contact_info           TEXT,
  direction              TEXT NOT NULL CHECK (direction IN ('payable', 'receivable')),
  original_amount_paise  BIGINT NOT NULL CHECK (original_amount_paise > 0),
  remaining_amount_paise BIGINT NOT NULL CHECK (remaining_amount_paise >= 0),
  description            TEXT NOT NULL,
  created_date           DATE NOT NULL,
  due_date               DATE,
  status                 TEXT NOT NULL CHECK (status IN ('pending', 'partially_paid', 'completed')),
  notes                  TEXT,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at             TIMESTAMPTZ,
  PRIMARY KEY (user_id, id),
  CONSTRAINT chk_remaining_lte_original
    CHECK (remaining_amount_paise <= original_amount_paise)
);

CREATE INDEX IF NOT EXISTS idx_pending_user_status
  ON pending_items (user_id, status);

CREATE INDEX IF NOT EXISTS idx_pending_user_updated
  ON pending_items (user_id, updated_at);

DROP TRIGGER IF EXISTS trg_pending_items_updated_at ON pending_items;
CREATE TRIGGER trg_pending_items_updated_at
  BEFORE UPDATE ON pending_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Pending Payment History (Settlement Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS pending_payment_history (
  id               TEXT NOT NULL,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pending_item_id  TEXT NOT NULL,
  amount_paise     BIGINT NOT NULL CHECK (amount_paise > 0),
  payment_date     DATE NOT NULL,
  transaction_id   TEXT,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, id),
  CONSTRAINT fk_payment_pending_item
    FOREIGN KEY (user_id, pending_item_id)
    REFERENCES pending_items(user_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_payment_transaction
    FOREIGN KEY (user_id, transaction_id)
    REFERENCES transactions(user_id, id)
    ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_payment_history_item
  ON pending_payment_history (user_id, pending_item_id);
