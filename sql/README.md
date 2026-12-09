# Expensi – PostgreSQL data layer

Expensi's front end (Next.js) keeps its state in the browser. This folder is the **relational database design and SQL analytics** that the same data model maps to: schema, seed data, reporting queries, stored logic, tests and an index benchmark. Everything runs on PostgreSQL 14+ (tested on 16).

```bash
./run_all.sh            # builds schema + seed + functions, runs queries and the test suite
psql -d expensi -f 06_performance.sql   # optional index benchmark (rolls back)
```

## Schema (10 tables, 2 views)

```mermaid
erDiagram
  users ||--o{ friendships : "user_id / friend_id"
  users ||--o{ group_members : joins
  groups ||--o{ group_members : has
  groups ||--o{ expenses : contains
  users ||--o{ expenses : "paid_by"
  categories ||--o{ expenses : classifies
  expenses ||--|{ expense_splits : "split into"
  users ||--o{ expense_splits : owes
  users ||--o{ settlements : "from_user / to_user"
  groups ||--o{ settlements : in
  users ||--o{ activity_log : generates
  currencies ||--o{ expenses : priced_in
```

| File | What it contains |
|---|---|
| `01_schema.sql` | Tables, PK/FK/CHECK/UNIQUE constraints, 12 secondary indexes (B-tree, case-insensitive unique, BRIN), views `v_group_balances` and `v_expense_feed`, deferred constraint triggers |
| `02_seed.sql` | Deterministic data: 8 users, 3 groups, 245 expenses, 1,158 splits across all four split methods, settlements, activity feed |
| `03_queries.sql` | 14 analytics queries, each documented with the question it answers |
| `04_functions.sql` | `simplify_group_debts()`, `add_expense_equal()`, `settle_up()`, `friend_degrees()` (recursive CTE) |
| `05_demo_and_tests.sql` | Demo output plus 8 self-checking assertions (all raise on failure) |
| `06_performance.sql` | `EXPLAIN ANALYZE` benchmark on 400k rows |

## Design decisions

* **Money is `NUMERIC(12,2)`, never float.** Equal splits allocate every paisa: the payer absorbs the rounding remainder.
* **Integrity lives in the database, not only the app.** A deferrable constraint trigger guarantees an expense's splits sum exactly to its amount; another rejects payers or split-holders who are not group members; `CHECK`s enforce positive amounts, valid enums and `user_id < friend_id` so a friendship is stored once.
* **Balances are derived, not stored.** `v_group_balances` computes *paid − owed + settlements sent − settlements received*, so it can never drift out of sync. Per group the balances always sum to zero (test T1).
* **Debt simplification in SQL.** `simplify_group_debts()` ports the greedy algorithm from `lib/debtSimplification.ts`: biggest debtor pays biggest creditor. It needs at most *n − 1* payments.

## SQL features used

JOINs (inner/left/self/lateral) · CTEs (incl. `WITH RECURSIVE`) · window functions (`LAG`, `RANK`, running `SUM`, `RANGE` frames) · `FILTER` aggregation · `percentile_cont` · `generate_series` gap-filling · `NOT EXISTS` anti-joins · `DISTINCT ON` · views · PL/pgSQL functions and procedures · constraint triggers · `EXPLAIN (ANALYZE, BUFFERS)`.

## Verified results

| Check | Result |
|---|---|
| Group balances sum to zero | 0.00 in all 3 groups |
| Splits ≠ amount / expenses with no splits / non-member splits | 0 rows each |
| Debt simplification (raw pairwise debts → payments) | Flat 6 → 3 · Goa trip 15 → 5 · Office lunch 10 → 4 |
| Tests T1–T8 | all pass |
| Group + date-range query on 400k rows | **19.9 ms → 0.066 ms**, 5,016 → 23 buffer hits, after adding `(group_id, expense_date DESC)` |
