-- =====================================================================
-- Expensi : demo + self-checking tests.  Any failed assertion RAISEs.
-- =====================================================================
SET search_path = expensi, public;
\pset null '-'

\echo '--- D1: simplified settlement plan per group'
SELECT g.name AS "group", s.from_name, s.to_name, s.amount
FROM groups g, LATERAL simplify_group_debts(g.id) s
ORDER BY g.id, s.amount DESC;

\echo '--- D2: transactions needed: raw pairwise debts vs simplified'
WITH raw AS (
    SELECT e.group_id, COUNT(DISTINCT LEAST(s.user_id,e.paid_by)::text || '-' || GREATEST(s.user_id,e.paid_by)::text) AS pairs
    FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
    WHERE e.group_id IS NOT NULL AND s.user_id <> e.paid_by GROUP BY e.group_id
)
SELECT g.name AS "group", raw.pairs AS raw_pairs,
       (SELECT COUNT(*) FROM simplify_group_debts(g.id)) AS simplified_payments
FROM groups g JOIN raw ON raw.group_id = g.id ORDER BY g.id;

\echo '--- D3: friend degrees from Aryan (user 3)'
SELECT * FROM friend_degrees(3) ORDER BY degree, name;

-- ---------------- TESTS ----------------------------------------------
BEGIN;
DO $$
DECLARE v_id INT; v_net NUMERIC; v_before NUMERIC; v_after NUMERIC; v_ok BOOLEAN;
BEGIN
    -- T1 balances in every group net to zero
    IF EXISTS (SELECT 1 FROM v_group_balances GROUP BY group_id HAVING SUM(net_balance) <> 0) THEN
        RAISE EXCEPTION 'T1 FAILED: group balances do not sum to zero'; END IF;

    -- T2 applying the simplified plan squares every member to 0
    FOR v_id IN SELECT id FROM groups LOOP
        SELECT COALESCE(MAX(ABS(b.net_balance
                 + COALESCE((SELECT SUM(amount) FROM simplify_group_debts(v_id) x WHERE x.from_user = b.user_id),0)
                 - COALESCE((SELECT SUM(amount) FROM simplify_group_debts(v_id) x WHERE x.to_user   = b.user_id),0))),0)
          INTO v_net FROM v_group_balances b WHERE b.group_id = v_id;
        IF v_net > 0.01 THEN RAISE EXCEPTION 'T2 FAILED: group % not settled by plan (residual %)', v_id, v_net; END IF;
    END LOOP;

    -- T3 simplified plan never needs more than (members - 1) payments
    IF EXISTS (SELECT 1 FROM groups g
               WHERE (SELECT COUNT(*) FROM simplify_group_debts(g.id)) >
                     (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) - 1) THEN
        RAISE EXCEPTION 'T3 FAILED: plan larger than n-1'; END IF;

    -- T4 add_expense_equal keeps splits == amount even when it does not divide evenly
    v_id := add_expense_equal('Test dinner (odd amount)', 1000.01, 'Food', 1, 1);
    IF (SELECT SUM(amount) FROM expense_splits WHERE expense_id = v_id) <> 1000.01 THEN
        RAISE EXCEPTION 'T4 FAILED: split total mismatch'; END IF;

    -- T5 settlement moves the balance by exactly the settled amount
    SELECT net_balance INTO v_before FROM v_group_balances WHERE group_id = 1 AND user_id = 3;
    CALL settle_up(3, 1, 500, 1);
    SELECT net_balance INTO v_after  FROM v_group_balances WHERE group_id = 1 AND user_id = 3;
    IF v_after - v_before <> 500 THEN RAISE EXCEPTION 'T5 FAILED: settlement delta % <> 500', v_after - v_before; END IF;
    RAISE NOTICE 'T1-T5 PASSED';
END $$;

-- T6 the DB itself rejects an expense whose splits do not add up
DO $$
BEGIN
    BEGIN
        SET CONSTRAINTS ALL IMMEDIATE;
        INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
        VALUES ('bad', 100, 'INR', 1, 1, 1, CURRENT_DATE);
        RAISE EXCEPTION 'T6 FAILED: bad expense was accepted';
    EXCEPTION WHEN check_violation THEN
        RAISE NOTICE 'T6 PASSED: unbalanced expense rejected';
    END;
END $$;

-- T7 a non-member cannot be charged on a group expense
DO $$
BEGIN
    BEGIN
        INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
        VALUES ('x', 100, 'INR', 1, 8, 1, CURRENT_DATE);     -- user 8 is not in group 1
        RAISE EXCEPTION 'T7 FAILED: non-member payer accepted';
    EXCEPTION WHEN raise_exception THEN
        IF SQLERRM LIKE 'T7 FAILED%' THEN RAISE; END IF;
        RAISE NOTICE 'T7 PASSED: non-member payer rejected';
    END;
END $$;

-- T8 duplicate / self friendship rejected
DO $$
BEGIN
    BEGIN INSERT INTO friendships (user_id, friend_id) VALUES (3, 3); RAISE EXCEPTION 'T8 FAILED';
    EXCEPTION WHEN check_violation THEN RAISE NOTICE 'T8 PASSED: self-friendship rejected'; END;
END $$;
ROLLBACK;   -- tests leave no data behind
\echo 'ALL TESTS COMPLETE'
