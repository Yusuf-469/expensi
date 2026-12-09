-- =====================================================================
-- Expensi : relational schema (PostgreSQL 14+)
-- Models the app's TypeScript types (types/index.ts) as a normalised,
-- constraint-enforced database: users, friendships, groups, expenses,
-- per-person splits, settlements and an activity feed.
-- =====================================================================

DROP SCHEMA IF EXISTS expensi CASCADE;
CREATE SCHEMA expensi;
SET search_path = expensi, public;

-- ---------- Reference tables (replace the TS union types) ------------
CREATE TABLE currencies (
    code    CHAR(3)      PRIMARY KEY,
    symbol  VARCHAR(4)   NOT NULL,
    name    VARCHAR(40)  NOT NULL
);

CREATE TABLE categories (
    id     SMALLSERIAL  PRIMARY KEY,
    name   VARCHAR(30)  NOT NULL UNIQUE,
    icon   VARCHAR(30)  NOT NULL,
    color  CHAR(7)      NOT NULL CHECK (color ~ '^#[0-9A-Fa-f]{6}$')
);

-- ---------- Users -----------------------------------------------------
CREATE TABLE users (
    id                  SERIAL        PRIMARY KEY,
    name                VARCHAR(80)   NOT NULL,
    email               VARCHAR(120)  NOT NULL,
    phone               VARCHAR(20),
    default_currency    CHAR(3)       NOT NULL DEFAULT 'INR' REFERENCES currencies(code),
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT users_email_format CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')
);
-- case-insensitive uniqueness for logins
CREATE UNIQUE INDEX ux_users_email_lower ON users (lower(email));

-- ---------- Friendships (one row per pair, stored once) ---------------
CREATE TABLE friendships (
    user_id      INT          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    friend_id    INT          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status       VARCHAR(10)  NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted')),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, friend_id),
    CHECK (user_id < friend_id)          -- canonical ordering: no duplicate / self pairs
);
CREATE INDEX ix_friendships_friend ON friendships (friend_id);

-- ---------- Groups ----------------------------------------------------
CREATE TABLE groups (
    id          SERIAL       PRIMARY KEY,
    name        VARCHAR(80)  NOT NULL,
    type        VARCHAR(10)  NOT NULL DEFAULT 'Other'
                CHECK (type IN ('Trip','Home','Event','Other')),
    currency    CHAR(3)      NOT NULL DEFAULT 'INR' REFERENCES currencies(code),
    created_by  INT          NOT NULL REFERENCES users(id),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE group_members (
    group_id   INT          NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    user_id    INT          NOT NULL REFERENCES users(id)  ON DELETE CASCADE,
    joined_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, user_id)
);
CREATE INDEX ix_group_members_user ON group_members (user_id);

-- ---------- Expenses --------------------------------------------------
CREATE TABLE expenses (
    id                  SERIAL         PRIMARY KEY,
    description         VARCHAR(120)   NOT NULL,
    amount              NUMERIC(12,2)  NOT NULL CHECK (amount > 0),
    currency            CHAR(3)        NOT NULL REFERENCES currencies(code),
    category_id         SMALLINT       NOT NULL REFERENCES categories(id),
    paid_by             INT            NOT NULL REFERENCES users(id),
    group_id            INT            REFERENCES groups(id) ON DELETE CASCADE,  -- NULL = friend-to-friend
    split_method        VARCHAR(10)    NOT NULL DEFAULT 'equal'
                        CHECK (split_method IN ('equal','exact','percentage','shares')),
    is_recurring        BOOLEAN        NOT NULL DEFAULT FALSE,
    recurring_frequency VARCHAR(10)    CHECK (recurring_frequency IN ('daily','weekly','monthly','yearly')),
    expense_date        DATE           NOT NULL,
    notes               TEXT,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT recurring_needs_frequency
        CHECK ((is_recurring AND recurring_frequency IS NOT NULL)
            OR (NOT is_recurring AND recurring_frequency IS NULL))
);
CREATE INDEX ix_expenses_group_date ON expenses (group_id, expense_date DESC);
CREATE INDEX ix_expenses_paid_by    ON expenses (paid_by, expense_date DESC);
CREATE INDEX ix_expenses_category   ON expenses (category_id);
CREATE INDEX ix_expenses_date_brin  ON expenses USING BRIN (expense_date);

-- ---------- Splits: who owes how much on each expense -----------------
CREATE TABLE expense_splits (
    expense_id  INT            NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    user_id     INT            NOT NULL REFERENCES users(id),
    amount      NUMERIC(12,2)  NOT NULL CHECK (amount >= 0),
    percentage  NUMERIC(5,2)   CHECK (percentage BETWEEN 0 AND 100),
    shares      SMALLINT       CHECK (shares > 0),
    PRIMARY KEY (expense_id, user_id)
);
CREATE INDEX ix_splits_user ON expense_splits (user_id);

-- ---------- Settlements ----------------------------------------------
CREATE TABLE settlements (
    id           SERIAL         PRIMARY KEY,
    from_user    INT            NOT NULL REFERENCES users(id),   -- payer of the settlement
    to_user      INT            NOT NULL REFERENCES users(id),   -- receiver
    amount       NUMERIC(12,2)  NOT NULL CHECK (amount > 0),
    currency     CHAR(3)        NOT NULL REFERENCES currencies(code),
    method       VARCHAR(10)    NOT NULL CHECK (method IN ('cash','stripe','venmo','paypal','upi')),
    group_id     INT            REFERENCES groups(id) ON DELETE SET NULL,
    notes        TEXT,
    settled_at   TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CHECK (from_user <> to_user)
);
CREATE INDEX ix_settlements_group ON settlements (group_id);
CREATE INDEX ix_settlements_users ON settlements (from_user, to_user);

-- ---------- Activity feed --------------------------------------------
CREATE TABLE activity_log (
    id           BIGSERIAL    PRIMARY KEY,
    user_id      INT          NOT NULL REFERENCES users(id),
    type         VARCHAR(20)  NOT NULL
                 CHECK (type IN ('expense_created','expense_updated','expense_deleted',
                                 'settlement','friend_added','group_created','group_joined','comment')),
    description  TEXT         NOT NULL,
    expense_id   INT,
    group_id     INT,
    amount       NUMERIC(12,2),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX ix_activity_user_time ON activity_log (user_id, created_at DESC);

-- =====================================================================
-- INTEGRITY: the splits of an expense must add up to its amount, and
-- the payer / every split-holder must belong to the expense's group.
-- Implemented as DEFERRABLE constraint triggers so an expense and its
-- splits can be inserted in any order inside one transaction.
-- =====================================================================
CREATE OR REPLACE FUNCTION fn_check_split_total() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    v_expense_id INT;
    v_amount     NUMERIC(12,2);
    v_total      NUMERIC(12,2);
BEGIN
    IF TG_TABLE_NAME = 'expenses' THEN
        v_expense_id := NEW.id;
    ELSIF TG_OP = 'DELETE' THEN
        v_expense_id := OLD.expense_id;
    ELSE
        v_expense_id := NEW.expense_id;
    END IF;
    SELECT amount INTO v_amount FROM expenses WHERE id = v_expense_id;
    IF v_amount IS NULL THEN RETURN NULL; END IF;            -- expense deleted: cascade handles splits
    SELECT COALESCE(SUM(amount),0) INTO v_total FROM expense_splits WHERE expense_id = v_expense_id;
    IF v_total <> v_amount THEN
        RAISE EXCEPTION 'Splits (%) do not add up to expense % amount (%)', v_total, v_expense_id, v_amount
              USING ERRCODE = 'check_violation';
    END IF;
    RETURN NULL;
END $$;

CREATE CONSTRAINT TRIGGER trg_split_total_on_split
    AFTER INSERT OR UPDATE OR DELETE ON expense_splits
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION fn_check_split_total();

CREATE CONSTRAINT TRIGGER trg_split_total_on_expense
    AFTER INSERT OR UPDATE OF amount ON expenses
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION fn_check_split_total();

CREATE OR REPLACE FUNCTION fn_check_group_membership() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE v_gid INT;
BEGIN
    IF TG_TABLE_NAME = 'expenses' THEN
        v_gid := NEW.group_id;
        IF v_gid IS NOT NULL AND NOT EXISTS
           (SELECT 1 FROM group_members WHERE group_id = v_gid AND user_id = NEW.paid_by) THEN
            RAISE EXCEPTION 'Payer % is not a member of group %', NEW.paid_by, v_gid;
        END IF;
    ELSE  -- expense_splits
        SELECT group_id INTO v_gid FROM expenses WHERE id = NEW.expense_id;
        IF v_gid IS NOT NULL AND NOT EXISTS
           (SELECT 1 FROM group_members WHERE group_id = v_gid AND user_id = NEW.user_id) THEN
            RAISE EXCEPTION 'User % is not a member of group %', NEW.user_id, v_gid;
        END IF;
    END IF;
    RETURN NEW;
END $$;

CREATE TRIGGER trg_member_check_expense BEFORE INSERT OR UPDATE OF paid_by, group_id ON expenses
    FOR EACH ROW EXECUTE FUNCTION fn_check_group_membership();
CREATE TRIGGER trg_member_check_split   BEFORE INSERT ON expense_splits
    FOR EACH ROW EXECUTE FUNCTION fn_check_group_membership();

CREATE OR REPLACE FUNCTION fn_touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER trg_expenses_touch BEFORE UPDATE ON expenses
    FOR EACH ROW EXECUTE FUNCTION fn_touch_updated_at();

-- =====================================================================
-- VIEWS
-- =====================================================================

-- Net position of every member of every group.
--   net = paid for others - own share + settlements paid - settlements received
-- Positive => the group owes this person; negative => this person owes the group.
CREATE VIEW v_group_balances AS
WITH paid AS (
    SELECT group_id, paid_by AS user_id, SUM(amount) AS paid
    FROM expenses WHERE group_id IS NOT NULL GROUP BY group_id, paid_by
), owed AS (
    SELECT e.group_id, s.user_id, SUM(s.amount) AS owed
    FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
    WHERE e.group_id IS NOT NULL GROUP BY e.group_id, s.user_id
), sent AS (
    SELECT group_id, from_user AS user_id, SUM(amount) AS sent
    FROM settlements WHERE group_id IS NOT NULL GROUP BY group_id, from_user
), received AS (
    SELECT group_id, to_user AS user_id, SUM(amount) AS received
    FROM settlements WHERE group_id IS NOT NULL GROUP BY group_id, to_user
)
SELECT gm.group_id,
       gm.user_id,
       COALESCE(p.paid,0)     AS paid,
       COALESCE(o.owed,0)     AS owed,
       COALESCE(s.sent,0)     AS settled_out,
       COALESCE(r.received,0) AS settled_in,
       COALESCE(p.paid,0) - COALESCE(o.owed,0)
         + COALESCE(s.sent,0) - COALESCE(r.received,0) AS net_balance
FROM group_members gm
LEFT JOIN paid     p ON (p.group_id, p.user_id) = (gm.group_id, gm.user_id)
LEFT JOIN owed     o ON (o.group_id, o.user_id) = (gm.group_id, gm.user_id)
LEFT JOIN sent     s ON (s.group_id, s.user_id) = (gm.group_id, gm.user_id)
LEFT JOIN received r ON (r.group_id, r.user_id) = (gm.group_id, gm.user_id);

-- Flattened expense feed used by the Expenses / Activity pages.
CREATE VIEW v_expense_feed AS
SELECT e.id, e.expense_date, e.description, e.amount, e.currency,
       c.name AS category, u.name AS paid_by_name, g.name AS group_name,
       (SELECT COUNT(*) FROM expense_splits s WHERE s.expense_id = e.id) AS split_count
FROM expenses e
JOIN categories c ON c.id = e.category_id
JOIN users u      ON u.id = e.paid_by
LEFT JOIN groups g ON g.id = e.group_id;

-- =====================================================================
-- Reference data (mirrors CURRENCIES / CATEGORIES in types/index.ts)
-- =====================================================================
INSERT INTO currencies VALUES
 ('USD','$','US Dollar'),('EUR','€','Euro'),('GBP','£','British Pound'),
 ('JPY','¥','Japanese Yen'),('INR','₹','Indian Rupee');

INSERT INTO categories (name, icon, color) VALUES
 ('Food','Utensils','#F97316'),('Travel','Plane','#3B82F6'),('Rent','Home','#8B5CF6'),
 ('Utilities','Zap','#EAB308'),('Entertainment','Film','#EC4899'),
 ('Shopping','ShoppingBag','#14B8A6'),('Health','Heart','#EF4444'),('Other','MoreHorizontal','#6B7280');
