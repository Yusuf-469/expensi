-- =====================================================================
-- Expensi : analytics & reporting queries
-- Each block states the business question it answers and the SQL
-- features it demonstrates. Run with:  psql -d expensi -f 03_queries.sql
-- =====================================================================
SET search_path = expensi, public;
\pset null '-'

-- ---------------------------------------------------------------------
-- Q1  Who owes what in each group?                  [view, multi-CTE, LEFT JOIN]
-- Positive net = group owes them, negative = they owe the group.
-- ---------------------------------------------------------------------
\echo '--- Q1: group balances'
SELECT g.name AS "group", u.name AS member,
       b.paid, b.owed, b.settled_out, b.settled_in, b.net_balance
FROM v_group_balances b
JOIN groups g ON g.id = b.group_id
JOIN users  u ON u.id = b.user_id
ORDER BY g.id, b.net_balance DESC;

-- Q1b  Sanity check: inside every group the balances MUST net to zero
\echo '--- Q1b: per-group balances sum to zero (expect 0.00 everywhere)'
SELECT group_id, SUM(net_balance) AS should_be_zero
FROM v_group_balances GROUP BY group_id ORDER BY group_id;

-- ---------------------------------------------------------------------
-- Q2  Pairwise debts inside a group (before simplification)
--                                   [self-join logic, UNION ALL, CASE]
-- ---------------------------------------------------------------------
\echo '--- Q2: pairwise net debt in Chennai Flat 4B'
WITH raw AS (                       -- debtor owes payer for every split row
    SELECT s.user_id AS debtor, e.paid_by AS creditor, SUM(s.amount) AS amt
    FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
    WHERE e.group_id = 1 AND s.user_id <> e.paid_by
    GROUP BY s.user_id, e.paid_by
    UNION ALL                       -- settlements reduce the debt (reverse direction)
    SELECT to_user, from_user, SUM(amount)
    FROM settlements WHERE group_id = 1 GROUP BY to_user, from_user
), netted AS (
    SELECT LEAST(debtor, creditor)    AS a,
           GREATEST(debtor, creditor) AS b,
           SUM(CASE WHEN debtor < creditor THEN amt ELSE -amt END) AS a_owes_b
    FROM raw GROUP BY 1,2
)
SELECT CASE WHEN a_owes_b > 0 THEN ua.name ELSE ub.name END AS debtor,
       CASE WHEN a_owes_b > 0 THEN ub.name ELSE ua.name END AS creditor,
       ABS(a_owes_b) AS amount
FROM netted n JOIN users ua ON ua.id = n.a JOIN users ub ON ub.id = n.b
WHERE a_owes_b <> 0
ORDER BY amount DESC;

-- ---------------------------------------------------------------------
-- Q3  Monthly spend per category with month-over-month growth
--                                              [window: LAG, date_trunc]
-- ---------------------------------------------------------------------
\echo '--- Q3: monthly spend by category with MoM %'
WITH monthly AS (
    SELECT date_trunc('month', e.expense_date)::date AS month,
           c.name AS category, SUM(e.amount) AS spend
    FROM expenses e JOIN categories c ON c.id = e.category_id
    GROUP BY 1,2
)
SELECT month, category, spend,
       LAG(spend) OVER w AS prev_month,
       ROUND(100.0 * (spend - LAG(spend) OVER w) / NULLIF(LAG(spend) OVER w,0), 1) AS mom_pct
FROM monthly
WINDOW w AS (PARTITION BY category ORDER BY month)
ORDER BY category, month;

-- ---------------------------------------------------------------------
-- Q4  Top 3 payers per group                   [RANK, DENSE_RANK, filtering]
-- ---------------------------------------------------------------------
\echo '--- Q4: top 3 payers in each group'
SELECT * FROM (
    SELECT g.name AS "group", u.name AS payer,
           COUNT(*) AS expenses_paid, SUM(e.amount) AS total_paid,
           RANK() OVER (PARTITION BY g.id ORDER BY SUM(e.amount) DESC) AS rnk
    FROM expenses e
    JOIN groups g ON g.id = e.group_id
    JOIN users  u ON u.id = e.paid_by
    GROUP BY g.id, g.name, u.id, u.name
) t WHERE rnk <= 3 ORDER BY "group", rnk;

-- ---------------------------------------------------------------------
-- Q5  Running total and 7-day moving average of Goa Trip spend
--                                     [SUM OVER, RANGE frame on a date]
-- ---------------------------------------------------------------------
\echo '--- Q5: Goa trip cumulative + 7-day moving average (first 10 days)'
WITH daily AS (
    SELECT expense_date, SUM(amount) AS day_total
    FROM expenses WHERE group_id = 2 GROUP BY expense_date
)
SELECT expense_date, day_total,
       SUM(day_total) OVER (ORDER BY expense_date) AS running_total,
       ROUND(AVG(day_total) OVER (ORDER BY expense_date
             RANGE BETWEEN INTERVAL '6 days' PRECEDING AND CURRENT ROW), 2) AS moving_avg_7d
FROM daily ORDER BY expense_date LIMIT 10;

-- ---------------------------------------------------------------------
-- Q6  Category share of total spend (powers the Analytics donut chart)
--                                        [window over aggregate, ratio]
-- ---------------------------------------------------------------------
\echo '--- Q6: category share of total spend'
SELECT c.name AS category, SUM(e.amount) AS spend,
       ROUND(100 * SUM(e.amount) / SUM(SUM(e.amount)) OVER (), 1) AS pct_of_total
FROM expenses e JOIN categories c ON c.id = e.category_id
GROUP BY c.name ORDER BY spend DESC;

-- ---------------------------------------------------------------------
-- Q7  Spend pivot: members x categories      [conditional aggregation FILTER]
-- ---------------------------------------------------------------------
\echo '--- Q7: personal share of spend by category (what each person actually consumed)'
SELECT u.name,
       SUM(s.amount) FILTER (WHERE c.name = 'Food')          AS food,
       SUM(s.amount) FILTER (WHERE c.name = 'Travel')        AS travel,
       SUM(s.amount) FILTER (WHERE c.name = 'Rent')          AS rent,
       SUM(s.amount) FILTER (WHERE c.name = 'Utilities')     AS utilities,
       SUM(s.amount) FILTER (WHERE c.name = 'Entertainment') AS entertainment,
       SUM(s.amount)                                         AS total
FROM expense_splits s
JOIN expenses   e ON e.id = s.expense_id
JOIN categories c ON c.id = e.category_id
JOIN users      u ON u.id = s.user_id
GROUP BY u.name ORDER BY total DESC;

-- ---------------------------------------------------------------------
-- Q8  Biggest single expenses with their share of the group's total
--                                      [correlated window, LIMIT, JOIN]
-- ---------------------------------------------------------------------
\echo '--- Q8: five biggest expenses and % of group total'
SELECT g.name AS "group", e.description, e.amount,
       ROUND(100 * e.amount / SUM(e.amount) OVER (PARTITION BY e.group_id), 2) AS pct_of_group
FROM expenses e JOIN groups g ON g.id = e.group_id
ORDER BY e.amount DESC LIMIT 5;

-- ---------------------------------------------------------------------
-- Q9  Dormant members: no expense paid or split in the last 30 days of data
--                                                [anti-join: NOT EXISTS]
-- ---------------------------------------------------------------------
\echo '--- Q9: users with no activity in the last 30 days of data'
SELECT u.id, u.name
FROM users u
WHERE NOT EXISTS (
    SELECT 1 FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
    WHERE s.user_id = u.id
      AND e.expense_date > (SELECT MAX(expense_date) FROM expenses) - 30)
ORDER BY u.id;

-- ---------------------------------------------------------------------
-- Q10 Recurring expenses and their next due date    [CASE on frequency]
-- ---------------------------------------------------------------------
\echo '--- Q10: latest occurrence of each recurring expense type + next due date'
SELECT DISTINCT ON (g.id, regexp_replace(e.description, ' #\d+$', ''))
       g.name AS "group",
       regexp_replace(e.description, ' #\d+$', '') AS expense,
       e.expense_date AS last_date,
       CASE e.recurring_frequency
            WHEN 'daily'   THEN e.expense_date + 1
            WHEN 'weekly'  THEN e.expense_date + 7
            WHEN 'monthly' THEN (e.expense_date + INTERVAL '1 month')::date
            WHEN 'yearly'  THEN (e.expense_date + INTERVAL '1 year')::date
       END AS next_due
FROM expenses e JOIN groups g ON g.id = e.group_id
WHERE e.is_recurring
ORDER BY g.id, regexp_replace(e.description, ' #\d+$', ''), e.expense_date DESC;

-- ---------------------------------------------------------------------
-- Q11 Median and P90 expense per category     [ordered-set aggregates]
-- ---------------------------------------------------------------------
\echo '--- Q11: median / p90 expense per category'
SELECT c.name AS category, COUNT(*) AS n,
       ROUND(AVG(e.amount),2)                                         AS mean,
       ROUND(percentile_cont(0.5) WITHIN GROUP (ORDER BY e.amount)::numeric,2) AS median,
       ROUND(percentile_cont(0.9) WITHIN GROUP (ORDER BY e.amount)::numeric,2) AS p90
FROM expenses e JOIN categories c ON c.id = e.category_id
GROUP BY c.name ORDER BY n DESC;

-- ---------------------------------------------------------------------
-- Q12 "People you may know": friends-of-friends who are not yet friends
--                                         [UNION, CTE, anti-join, GROUP BY]
-- ---------------------------------------------------------------------
\echo '--- Q12: friend suggestions for Aryan (user 3) ranked by mutual friends'
WITH edges AS (
    SELECT user_id AS a, friend_id AS b FROM friendships WHERE status = 'accepted'
    UNION ALL
    SELECT friend_id, user_id          FROM friendships WHERE status = 'accepted'
)
SELECT u.name AS suggestion, COUNT(*) AS mutual_friends
FROM edges f1
JOIN edges f2 ON f2.a = f1.b AND f2.b <> f1.a
JOIN users u  ON u.id = f2.b
WHERE f1.a = 3
  AND f2.b <> 3
  AND NOT EXISTS (SELECT 1 FROM edges x WHERE x.a = 3 AND x.b = f2.b)
GROUP BY u.name ORDER BY mutual_friends DESC, u.name;

-- ---------------------------------------------------------------------
-- Q13 Calendar report with gap filling: every month Jan-May, even empty
--                                  [generate_series, LEFT JOIN, COALESCE]
-- ---------------------------------------------------------------------
\echo '--- Q13: gap-filled monthly totals for Chennai Flat 4B'
SELECT to_char(m, 'Mon YYYY') AS month, COALESCE(SUM(e.amount),0) AS spend, COUNT(e.id) AS expenses
FROM generate_series('2026-01-01'::date, '2026-06-01', '1 month') AS m
LEFT JOIN expenses e ON e.group_id = 1 AND date_trunc('month', e.expense_date) = m
GROUP BY m ORDER BY m;

-- ---------------------------------------------------------------------
-- Q14 Data-quality audits (all must return zero rows)
-- ---------------------------------------------------------------------
\echo '--- Q14a: expenses whose splits do not add up (expect 0 rows)'
SELECT e.id, e.amount, SUM(s.amount) AS split_total
FROM expenses e JOIN expense_splits s ON s.expense_id = e.id
GROUP BY e.id, e.amount HAVING e.amount <> SUM(s.amount);

\echo '--- Q14b: expenses with no splits (expect 0 rows)'
SELECT e.id FROM expenses e LEFT JOIN expense_splits s ON s.expense_id = e.id WHERE s.expense_id IS NULL;

\echo '--- Q14c: split holders who are not group members (expect 0 rows)'
SELECT s.expense_id, s.user_id
FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
WHERE e.group_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = e.group_id AND gm.user_id = s.user_id);
