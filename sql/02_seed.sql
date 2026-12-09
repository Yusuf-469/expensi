-- =====================================================================
-- Expensi : deterministic seed data (no random(): results are repeatable)
-- ~8 users, 3 groups, ~240 expenses, all split methods, settlements.
-- =====================================================================
SET search_path = expensi, public;

INSERT INTO users (name, email, phone, default_currency, created_at) VALUES
 ('Yusuf Jawed',   'yusuf@example.com',   '9000000001', 'INR', '2026-01-05'),
 ('Ansul Mishra',  'ansul@example.com',   '9000000002', 'INR', '2026-01-06'),
 ('Aryan Sharma',  'aryan@example.com',   '9000000003', 'INR', '2026-01-06'),
 ('Riya Kapoor',   'riya@example.com',    '9000000004', 'INR', '2026-01-09'),
 ('Karan Mehta',   'karan@example.com',   '9000000005', 'INR', '2026-01-12'),
 ('Sneha Iyer',    'sneha@example.com',   '9000000006', 'INR', '2026-02-01'),
 ('Rohit Verma',   'rohit@example.com',   '9000000007', 'INR', '2026-02-14'),
 ('Meera Nair',    'meera@example.com',   '9000000008', 'USD', '2026-03-02');

-- friendships (user_id < friend_id by constraint)
INSERT INTO friendships (user_id, friend_id, status, created_at) VALUES
 (1,2,'accepted','2026-01-07'),(1,3,'accepted','2026-01-07'),(1,4,'accepted','2026-01-10'),
 (1,5,'accepted','2026-01-13'),(1,6,'accepted','2026-02-02'),(1,7,'accepted','2026-02-15'),
 (2,3,'accepted','2026-01-08'),(2,5,'accepted','2026-01-14'),(4,6,'accepted','2026-02-03'),
 (1,8,'pending','2026-03-03');

INSERT INTO groups (name, type, currency, created_by, created_at) VALUES
 ('Chennai Flat 4B',   'Home',  'INR', 1, '2026-01-10'),
 ('Goa Trip 2026',     'Trip',  'INR', 4, '2026-02-20'),
 ('Office Lunch Gang', 'Other', 'INR', 2, '2026-03-01');

INSERT INTO group_members (group_id, user_id, joined_at) VALUES
 (1,1,'2026-01-10'),(1,2,'2026-01-10'),(1,3,'2026-01-10'),(1,5,'2026-01-12'),
 (2,1,'2026-02-20'),(2,2,'2026-02-20'),(2,4,'2026-02-20'),(2,5,'2026-02-21'),(2,6,'2026-02-21'),(2,7,'2026-02-22'),
 (3,2,'2026-03-01'),(3,3,'2026-03-01'),(3,5,'2026-03-01'),(3,6,'2026-03-02'),(3,7,'2026-03-02');

-- ---------------------------------------------------------------------
-- Bulk expenses with EQUAL splits. Every cent is allocated: the payer
-- absorbs the rounding remainder so splits always sum to the amount.
-- ---------------------------------------------------------------------
DO $$
DECLARE
    g        RECORD;
    members  INT[];
    n        INT;
    i        INT;
    v_cat    TEXT;
    v_desc   TEXT;
    v_amt    NUMERIC(12,2);
    v_payer  INT;
    v_id     INT;
    v_base   NUMERIC(12,2);
    cats_home  TEXT[] := ARRAY['Rent','Utilities','Food','Shopping','Utilities','Food'];
    cats_trip  TEXT[] := ARRAY['Travel','Food','Entertainment','Food','Travel','Shopping'];
    cats_lunch TEXT[] := ARRAY['Food','Food','Food','Entertainment','Food','Health'];
    descs_home  TEXT[] := ARRAY['Monthly rent share','Electricity bill','Groceries','Kitchen supplies','Wi-Fi bill','Dinner order'];
    descs_trip  TEXT[] := ARRAY['Cab / fuel','Beach shack dinner','Water sports','Seafood lunch','Hotel booking','Souvenirs'];
    descs_lunch TEXT[] := ARRAY['Biryani lunch','Thali','Pizza Friday','Movie + snacks','Cafe coffee','Pharmacy run'];
    n_exp INT;
    start_d DATE;
BEGIN
    FOR g IN SELECT id, type FROM groups ORDER BY id LOOP
        SELECT array_agg(user_id ORDER BY user_id) INTO members FROM group_members WHERE group_id = g.id;
        n := array_length(members,1);
        n_exp   := CASE g.id WHEN 1 THEN 110 WHEN 2 THEN 50 ELSE 80 END;
        start_d := CASE g.id WHEN 1 THEN DATE '2026-01-15' WHEN 2 THEN DATE '2026-02-25' ELSE DATE '2026-03-03' END;
        FOR i IN 1..n_exp LOOP
            v_payer := members[1 + ((i + i / n + g.id) % n)];
            v_cat   := CASE g.id WHEN 1 THEN cats_home[1 + (i % 6)]  WHEN 2 THEN cats_trip[1 + (i % 6)]  ELSE cats_lunch[1 + (i % 6)] END;
            v_desc  := CASE g.id WHEN 1 THEN descs_home[1 + (i % 6)] WHEN 2 THEN descs_trip[1 + (i % 6)] ELSE descs_lunch[1 + (i % 6)] END;
            v_base  := CASE v_cat WHEN 'Rent' THEN 12000 WHEN 'Travel' THEN 3200 WHEN 'Utilities' THEN 1400
                                  WHEN 'Shopping' THEN 900 WHEN 'Entertainment' THEN 1100 WHEN 'Health' THEN 450 ELSE 800 END;
            v_amt   := v_base + ((i * 137) % 700) + ((i * 13) % 100) / 100.0;

            INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id,
                                  split_method, is_recurring, recurring_frequency, expense_date)
            VALUES (v_desc || ' #' || i, v_amt, 'INR',
                    (SELECT id FROM categories WHERE name = v_cat), v_payer, g.id, 'equal',
                    (g.id = 1 AND v_cat IN ('Rent','Utilities')),
                    CASE WHEN g.id = 1 AND v_cat IN ('Rent','Utilities') THEN 'monthly' END,
                    start_d + i)
            RETURNING id INTO v_id;

            -- equal split, remainder to the payer
            INSERT INTO expense_splits (expense_id, user_id, amount, shares)
            SELECT v_id, m,
                   TRUNC(v_amt / n, 2) + CASE WHEN m = v_payer THEN v_amt - TRUNC(v_amt / n, 2) * n ELSE 0 END,
                   1
            FROM unnest(members) AS m;
        END LOOP;
    END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Hand-written expenses that exercise the other split methods
-- ---------------------------------------------------------------------
BEGIN;
-- EXACT: flat dinner where everyone ordered differently
WITH e AS (
  INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date, notes)
  VALUES ('Farewell dinner (exact)', 3000, 'INR', (SELECT id FROM categories WHERE name='Food'), 1, 1, 'exact', '2026-05-02', 'Everyone ordered differently')
  RETURNING id)
INSERT INTO expense_splits (expense_id, user_id, amount)
SELECT e.id, v.u, v.a FROM e, (VALUES (1,900.00),(2,700.00),(3,800.00),(5,600.00)) AS v(u,a);

-- PERCENTAGE: electricity split by room size (40/20/20/20)
WITH e AS (
  INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date)
  VALUES ('Electricity (by room size)', 2500, 'INR', (SELECT id FROM categories WHERE name='Utilities'), 2, 1, 'percentage', '2026-05-05')
  RETURNING id)
INSERT INTO expense_splits (expense_id, user_id, amount, percentage)
SELECT e.id, v.u, v.a, v.p FROM e, (VALUES (1,1000.00,40.00),(2,500.00,20.00),(3,500.00,20.00),(5,500.00,20.00)) AS v(u,a,p);

-- SHARES: Goa villa, couples take 2 shares, singles take 1 (total 8 shares)
WITH e AS (
  INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date)
  VALUES ('Goa villa (by shares)', 16000, 'INR', (SELECT id FROM categories WHERE name='Travel'), 4, 2, 'shares', '2026-03-10')
  RETURNING id)
INSERT INTO expense_splits (expense_id, user_id, amount, shares)
SELECT e.id, v.u, v.a, v.s FROM e,
 (VALUES (1,2000.00,1),(2,4000.00,2),(4,4000.00,2),(5,2000.00,1),(6,2000.00,1),(7,2000.00,1)) AS v(u,a,s);

-- FRIEND-TO-FRIEND (no group): Yusuf <-> Riya
WITH e AS (
  INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date)
  VALUES ('Concert tickets', 4000, 'INR', (SELECT id FROM categories WHERE name='Entertainment'), 1, NULL, 'equal', '2026-04-12')
  RETURNING id)
INSERT INTO expense_splits (expense_id, user_id, amount) SELECT e.id, v.u, 2000 FROM e, (VALUES (1),(4)) AS v(u);

WITH e AS (
  INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date)
  VALUES ('Cab to airport', 1250, 'INR', (SELECT id FROM categories WHERE name='Travel'), 4, NULL, 'equal', '2026-04-20')
  RETURNING id)
INSERT INTO expense_splits (expense_id, user_id, amount) SELECT e.id, v.u, v.a FROM e, (VALUES (1,625.00),(4,625.00)) AS v(u,a);
COMMIT;

-- ---------------------------------------------------------------------
-- Settlements (partial payments toward group debts)
-- ---------------------------------------------------------------------
INSERT INTO settlements (from_user, to_user, amount, currency, method, group_id, settled_at) VALUES
 (3, 1, 4000, 'INR', 'upi',  1, '2026-03-30 18:10+05:30'),
 (5, 2, 2500, 'INR', 'cash', 1, '2026-04-05 20:00+05:30'),
 (7, 4, 6000, 'INR', 'upi',  2, '2026-04-02 11:30+05:30'),
 (6, 4, 3000, 'INR', 'upi',  2, '2026-04-03 09:15+05:30'),
 (3, 5, 1500, 'INR', 'upi',  3, '2026-04-30 13:00+05:30'),
 (4, 1, 1000, 'INR', 'upi', NULL, '2026-05-01 10:00+05:30');

-- Activity feed generated from the data itself
INSERT INTO activity_log (user_id, type, description, expense_id, group_id, amount, created_at)
SELECT e.paid_by, 'expense_created', 'Added "' || e.description || '"', e.id, e.group_id, e.amount,
       e.expense_date::timestamptz + interval '12 hours'
FROM expenses e;
INSERT INTO activity_log (user_id, type, description, group_id, amount, created_at)
SELECT s.from_user, 'settlement', 'Settled up via ' || s.method, s.group_id, s.amount, s.settled_at FROM settlements s;

ANALYZE;
