"use client";

import { useCallback, useEffect, useState } from "react";
import type { PGlite } from "@electric-sql/pglite";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inr } from "@/lib/sqlLab/db";

interface Bal { id: number; name: string; net: number; paid: number; owed: number }
interface Pay { from_user: number; from_name: string; to_user: number; to_name: string; amount: number }
interface Member { id: number; name: string }
interface Group { id: number; name: string }
interface Feed { id: number; expense_date: string; description: string; amount: number; category: string; paid_by_name: string }

const CATS = ["Food", "Travel", "Rent", "Utilities", "Entertainment", "Shopping", "Health", "Other"];

// Pairwise net debts (before simplification): the "raw" number to beat.
const PAIR_SQL = `
WITH raw AS (
  SELECT s.user_id AS debtor, e.paid_by AS creditor, SUM(s.amount) AS amt
  FROM expense_splits s JOIN expenses e ON e.id = s.expense_id
  WHERE e.group_id = $1 AND s.user_id <> e.paid_by GROUP BY 1,2
  UNION ALL
  SELECT to_user, from_user, SUM(amount) FROM settlements WHERE group_id = $1 GROUP BY 1,2
), netted AS (
  SELECT LEAST(debtor,creditor) a, GREATEST(debtor,creditor) b,
         SUM(CASE WHEN debtor < creditor THEN amt ELSE -amt END) v
  FROM raw GROUP BY 1,2)
SELECT COUNT(*)::int AS n FROM netted WHERE ABS(v) >= 0.01`;

export function Ledger({ db, version, bump }: { db: PGlite; version: number; bump: () => void }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [gid, setGid] = useState(1);
  const [members, setMembers] = useState<Member[]>([]);
  const [bals, setBals] = useState<Bal[]>([]);
  const [plan, setPlan] = useState<Pay[]>([]);
  const [rawPairs, setRawPairs] = useState(0);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [last, setLast] = useState<{ sql: string; ms: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [desc, setDesc] = useState("Late-night dosa");
  const [amount, setAmount] = useState("1250.50");
  const [cat, setCat] = useState("Food");
  const [payer, setPayer] = useState<number>(1);

  const load = useCallback(async () => {
    const g = await db.query<Group>("SELECT id, name FROM groups ORDER BY id");
    setGroups(g.rows);
    const m = await db.query<Member>(
      "SELECT u.id, u.name FROM group_members gm JOIN users u ON u.id = gm.user_id WHERE gm.group_id = $1 ORDER BY u.id", [gid]);
    setMembers(m.rows);
    setPayer((p) => (m.rows.some((x) => x.id === p) ? p : m.rows[0]?.id ?? 1));
    const b = await db.query<Bal>(
      `SELECT u.id, u.name, b.net_balance::float8 AS net, b.paid::float8 AS paid, b.owed::float8 AS owed
       FROM v_group_balances b JOIN users u ON u.id = b.user_id WHERE b.group_id = $1 ORDER BY b.net_balance DESC`, [gid]);
    setBals(b.rows);
    const p = await db.query<Pay>(
      "SELECT from_user, from_name, to_user, to_name, amount::float8 AS amount FROM simplify_group_debts($1) ORDER BY amount DESC", [gid]);
    setPlan(p.rows);
    setRawPairs((await db.query<{ n: number }>(PAIR_SQL, [gid])).rows[0].n);
    const f = await db.query<Feed>(
      `SELECT e.id, to_char(e.expense_date,'DD Mon') AS expense_date, e.description, e.amount::float8 AS amount,
              c.name AS category, u.name AS paid_by_name
       FROM expenses e JOIN categories c ON c.id = e.category_id JOIN users u ON u.id = e.paid_by
       WHERE e.group_id = $1 ORDER BY e.id DESC LIMIT 5`, [gid]);
    setFeed(f.rows);
  }, [db, gid]);

  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load, version]);

  const exec = async (shown: string, fn: () => Promise<unknown>) => {
    setErr(null);
    const t0 = performance.now();
    try {
      await fn();
      setLast({ sql: shown, ms: performance.now() - t0 });
      bump();
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const addExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!desc.trim() || !(amt > 0)) { setErr("Enter a description and an amount above zero."); return; }
    exec(
      `SELECT add_expense_equal('${desc.replace(/'/g, "''")}', ${amt}, '${cat}', ${payer}, ${gid});`,
      () => db.query("SELECT add_expense_equal($1, $2, $3, $4, $5)", [desc.trim(), amt, cat, payer, gid]),
    );
  };

  const settle = (p: Pay) =>
    exec(
      `CALL settle_up(${p.from_user}, ${p.to_user}, ${p.amount}, ${gid});`,
      () => db.query("CALL settle_up($1, $2, $3, $4)", [p.from_user, p.to_user, p.amount, gid]),
    );

  const maxAbs = Math.max(1, ...bals.map((b) => Math.abs(b.net)));
  const settled = plan.length === 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* ---------- left: balances ---------- */}
      <section aria-labelledby="bal-h">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="bal-h" className="text-lg font-semibold">Who is ahead, who is behind</h2>
          <div role="tablist" aria-label="Group" className="-mx-1 flex max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1 [scrollbar-width:none] sm:mx-0">
            {groups.map((g) => (
              <button key={g.id} role="tab" aria-selected={g.id === gid} onClick={() => setGid(g.id)}
                className={`min-h-10 shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--expensi)] ${
                  g.id === gid ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {g.name}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-1 max-w-prose text-sm text-muted-foreground">
          Computed live from <code className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs">v_group_balances</code>: paid, minus own share, plus settlements. The bars always cancel out to zero.
        </p>

        <ul className="mt-6 space-y-3">
          {bals.map((b) => {
            const w = (Math.abs(b.net) / maxAbs) * 50;
            const pos = b.net >= 0;
            return (
              <li key={b.id} className="grid grid-cols-[5.5rem_1fr_5.75rem] items-center gap-2 text-[13px] sm:grid-cols-[7.5rem_1fr_6.5rem] sm:gap-3 sm:text-sm">
                <span className="truncate">{b.name}</span>
                <div className="relative h-6" role="img" aria-label={`${b.name} ${pos ? "is owed" : "owes"} ${inr(Math.abs(b.net))}`}>
                  <div className="absolute left-1/2 top-0 h-full w-px bg-border" />
                  <div
                    className="absolute top-1 h-4 rounded-sm transition-[width,left] duration-500 ease-out motion-reduce:transition-none"
                    style={{
                      width: `${w}%`,
                      left: pos ? "50%" : `${50 - w}%`,
                      background: pos ? "var(--expensi)" : "#E2704A",
                    }}
                  />
                </div>
                <span className={`text-right font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums ${pos ? "text-[var(--expensi)]" : "text-[#C2512E]"}`}>
                  {pos ? "+" : "−"}{inr(Math.abs(b.net))}
                </span>
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-right text-xs text-muted-foreground font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums">
          sum = {inr(Math.round(bals.reduce((s, b) => s + b.net, 0) * 100) / 100 + 0)}
        </p>

        {/* add expense */}
        <form onSubmit={addExpense} className="mt-10 border-t border-border pt-6">
          <h3 className="font-semibold">Add an expense</h3>
          <p className="text-sm text-muted-foreground">Splits equally. The payer absorbs any leftover paisa, so splits always add up.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="d">Description</Label>
              <Input id="d" value={desc} onChange={(e) => setDesc(e.target.value)} className="h-11 text-base sm:h-9 sm:text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="a">Amount (₹)</Label>
              <Input id="a" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-11 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-base sm:h-9 sm:text-sm" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="c">Category</Label>
              <select id="c" value={cat} onChange={(e) => setCat(e.target.value)}
                className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base focus-visible:outline-2 focus-visible:outline-[var(--expensi)] sm:h-9 sm:text-sm">
                {CATS.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="p">Paid by</Label>
              <select id="p" value={payer} onChange={(e) => setPayer(Number(e.target.value))}
                className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base focus-visible:outline-2 focus-visible:outline-[var(--expensi)] sm:h-9 sm:text-sm">
                {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </div>
          <Button type="submit" className="mt-4 h-11 w-full bg-[var(--expensi)] sm:h-9 sm:w-auto text-white hover:bg-[var(--expensi-dark)]">Add expense</Button>
        </form>

        <div className="mt-8">
          <h3 className="text-sm font-semibold">Latest in this group</h3>
          <ul className="mt-2 divide-y divide-border text-sm">
            {feed.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate">{f.description} <span className="text-muted-foreground">· {f.paid_by_name}, {f.expense_date}</span></span>
                <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums">{inr(f.amount)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- right: the settlement slip ---------- */}
      <section aria-labelledby="plan-h" className="lg:pt-1">
        <div className="relative bg-card px-4 pb-8 pt-6 shadow-sm ring-1 ring-border sm:px-6 sm:pt-7"
          style={{ clipPath: "polygon(0 0,100% 0,100% calc(100% - 10px),96% 100%,92% calc(100% - 10px),88% 100%,84% calc(100% - 10px),80% 100%,76% calc(100% - 10px),72% 100%,68% calc(100% - 10px),64% 100%,60% calc(100% - 10px),56% 100%,52% calc(100% - 10px),48% 100%,44% calc(100% - 10px),40% 100%,36% calc(100% - 10px),32% 100%,28% calc(100% - 10px),24% 100%,20% calc(100% - 10px),16% 100%,12% calc(100% - 10px),8% 100%,4% calc(100% - 10px),0 100%)" }}>
          <h2 id="plan-h" className="text-lg font-semibold">Settle everything in</h2>
          <div className="mt-1 flex items-end gap-4">
            <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-5xl font-semibold leading-none sm:text-6xl tabular-nums text-[var(--expensi)]">{plan.length}</span>
            <span className="pb-1 text-sm text-muted-foreground">
              {plan.length === 1 ? "payment" : "payments"}, down from <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums text-foreground">{rawPairs}</span> pairwise debts
            </span>
          </div>

          <ol className="mt-6 divide-y divide-dashed divide-border border-y border-dashed border-border">
            {settled && <li className="py-6 text-sm text-muted-foreground">Everyone is square. Add an expense to see the plan recompute.</li>}
            {plan.map((p) => (
              <li key={`${p.from_user}-${p.to_user}`} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <div className="truncate"><span className="font-medium">{p.from_name}</span> pays <span className="font-medium">{p.to_name}</span></div>
                  <div className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums text-muted-foreground">{inr(p.amount)}</div>
                </div>
                <Button size="sm" variant="outline" className="min-h-10 shrink-0" onClick={() => settle(p)} aria-label={`Record ${p.from_name} paying ${p.to_name} ${inr(p.amount)}`}>Mark paid</Button>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs text-muted-foreground">
            Greedy match: the biggest debtor pays the biggest creditor, so a group of n people never needs more than n − 1 payments.
          </p>
        </div>

        <div className="mt-8">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">Last statement sent to PostgreSQL</h3>
            {last && <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs text-muted-foreground tabular-nums">{last.ms.toFixed(1)} ms</span>}
          </div>
          <pre aria-live="polite" className="mt-2 min-h-16 overflow-x-auto rounded-md bg-slate-950 p-3 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs leading-relaxed text-emerald-200">
            {last ? last.sql : "-- Add an expense or mark a payment as paid.\n-- The SQL that ran appears here."}
          </pre>
          {err && (
            <p role="alert" className="mt-3 rounded-md border border-[#E2704A]/50 bg-[#E2704A]/10 p-3 text-sm">
              <span className="font-medium">PostgreSQL rejected that:</span> {err}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
