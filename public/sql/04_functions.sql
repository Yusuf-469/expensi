-- =====================================================================
-- Expensi : stored logic
--   simplify_group_debts()  - SQL port of lib/debtSimplification.ts
--   add_expense_equal()     - atomic "add expense + equal splits"
--   settle_up()             - record a settlement + feed entry
--   friend_degrees()        - recursive CTE (BFS over friendships)
-- =====================================================================
SET search_path = expensi, public;

-- ---------------------------------------------------------------------
-- Greedy debt simplification: match the biggest debtor with the biggest
-- creditor until everyone is square. Produces at most (members - 1)
-- payments, versus up to n*(n-1)/2 raw pairwise debts.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION simplify_group_debts(p_group_id INT)
RETURNS TABLE (from_user INT, from_name TEXT, to_user INT, to_name TEXT, amount NUMERIC(12,2))
LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_ids  INT[];
    v_bal  NUMERIC[];
    i INT; j INT; k INT;
    v_amt NUMERIC(12,2);
BEGIN
    SELECT array_agg(user_id ORDER BY user_id), array_agg(net_balance ORDER BY user_id)
      INTO v_ids, v_bal FROM v_group_balances WHERE group_id = p_group_id;
    IF v_ids IS NULL THEN RETURN; END IF;

    LOOP
        i := NULL; j := NULL;
        FOR k IN 1..array_length(v_ids,1) LOOP          -- biggest debtor (i) and creditor (j)
            IF v_bal[k] < -0.01 AND (i IS NULL OR v_bal[k] < v_bal[i]) THEN i := k; END IF;
            IF v_bal[k] >  0.01 AND (j IS NULL OR v_bal[k] > v_bal[j]) THEN j := k; END IF;
        END LOOP;
        EXIT WHEN i IS NULL OR j IS NULL;

        v_amt := LEAST(-v_bal[i], v_bal[j]);
        v_bal[i] := v_bal[i] + v_amt;
        v_bal[j] := v_bal[j] - v_amt;

        from_user := v_ids[i];  to_user := v_ids[j];  amount := v_amt;
        SELECT u.name INTO from_name FROM users u WHERE u.id = v_ids[i];
        SELECT u.name INTO to_name   FROM users u WHERE u.id = v_ids[j];
        RETURN NEXT;
    END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- Atomic expense creation. The deferred constraint triggers validate
-- that splits equal the amount when the transaction commits.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION add_expense_equal(
    p_description TEXT, p_amount NUMERIC, p_category TEXT,
    p_paid_by INT, p_group_id INT, p_date DATE DEFAULT CURRENT_DATE)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    v_id INT; v_n INT; v_each NUMERIC(12,2);
BEGIN
    SELECT COUNT(*) INTO v_n FROM group_members WHERE group_id = p_group_id;
    IF v_n = 0 THEN RAISE EXCEPTION 'Group % has no members', p_group_id; END IF;
    v_each := TRUNC(p_amount / v_n, 2);

    INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, split_method, expense_date)
    VALUES (p_description, p_amount,
            (SELECT currency FROM groups WHERE id = p_group_id),
            (SELECT id FROM categories WHERE name = p_category),
            p_paid_by, p_group_id, 'equal', p_date)
    RETURNING id INTO v_id;

    INSERT INTO expense_splits (expense_id, user_id, amount, shares)
    SELECT v_id, user_id,
           v_each + CASE WHEN user_id = p_paid_by THEN p_amount - v_each * v_n ELSE 0 END, 1
    FROM group_members WHERE group_id = p_group_id;

    INSERT INTO activity_log (user_id, type, description, expense_id, group_id, amount)
    VALUES (p_paid_by, 'expense_created', 'Added "' || p_description || '"', v_id, p_group_id, p_amount);
    RETURN v_id;
END $$;

CREATE OR REPLACE PROCEDURE settle_up(p_from INT, p_to INT, p_amount NUMERIC, p_group INT, p_method TEXT DEFAULT 'upi')
LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO settlements (from_user, to_user, amount, currency, method, group_id)
    VALUES (p_from, p_to, p_amount, (SELECT currency FROM groups WHERE id = p_group), p_method, p_group);
    INSERT INTO activity_log (user_id, type, description, group_id, amount)
    VALUES (p_from, 'settlement', 'Settled up via ' || p_method, p_group, p_amount);
END $$;

-- ---------------------------------------------------------------------
-- Degrees of separation between two users: recursive CTE (BFS) with
-- cycle protection through the path array.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION friend_degrees(p_start INT)
RETURNS TABLE (user_id INT, name TEXT, degree INT, path TEXT)
LANGUAGE sql STABLE AS $$
    WITH RECURSIVE edges AS (
        SELECT f.user_id AS a, f.friend_id AS b FROM friendships f WHERE status = 'accepted'
        UNION ALL
        SELECT f.friend_id, f.user_id FROM friendships f WHERE status = 'accepted'
    ), walk AS (
        SELECT p_start AS uid, 0 AS deg, ARRAY[p_start] AS trail
        UNION ALL
        SELECT e.b, w.deg + 1, w.trail || e.b
        FROM walk w JOIN edges e ON e.a = w.uid
        WHERE NOT e.b = ANY (w.trail)                 -- never revisit a node
    )
    SELECT DISTINCT ON (w.uid) w.uid, u.name, w.deg,
           (SELECT string_agg(x.name, ' -> ' ORDER BY ord)
              FROM unnest(w.trail) WITH ORDINALITY AS t(uid, ord)
              JOIN users x ON x.id = t.uid)
    FROM walk w JOIN users u ON u.id = w.uid
    ORDER BY w.uid, w.deg;
$$;
