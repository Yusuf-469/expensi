-- =====================================================================
-- Expensi : index benchmark (needs a superuser; everything is rolled back)
-- Loads 400k synthetic expenses, then compares the "expenses of group X
-- in a date range" query with and without the composite index.
-- Bulk-loads with triggers off (session_replication_role = replica).
-- =====================================================================
SET search_path = expensi, public;
BEGIN;
SET LOCAL session_replication_role = replica;

INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
SELECT 'bulk ' || i, 100 + (i % 900), 'INR', 1 + (i % 7), 1 + (i % 7), 1 + (i % 3),
       DATE '2024-01-01' + (i % 900)
FROM generate_series(1, 400000) AS i;
ANALYZE expenses;

\echo '=== WITHOUT composite index (drop it) ==='
DROP INDEX ix_expenses_group_date;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY ON)
SELECT id, amount FROM expenses
WHERE group_id = 2 AND expense_date BETWEEN '2025-03-01' AND '2025-03-31'
ORDER BY expense_date DESC LIMIT 20;

\echo '=== WITH composite index (group_id, expense_date DESC) ==='
CREATE INDEX ix_expenses_group_date ON expenses (group_id, expense_date DESC);
ANALYZE expenses;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF, TIMING OFF, SUMMARY ON)
SELECT id, amount FROM expenses
WHERE group_id = 2 AND expense_date BETWEEN '2025-03-01' AND '2025-03-31'
ORDER BY expense_date DESC LIMIT 20;
ROLLBACK;
