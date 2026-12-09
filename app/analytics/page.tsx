"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppLayout } from "@/components/expensi/AppLayout";
import { CategoryChip, EmptyNote, PageHeader, Panel } from "@/components/expensi/Bits";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import type { Category } from "@/types";
import { CATEGORY_HUE, cn, formatDate, formatMoneyShort } from "@/lib/utils";

export default function AnalyticsPage() {
  return (
    <AppLayout>
      <Analytics />
    </AppLayout>
  );
}

type Range = "30d" | "90d" | "12m";
type Metric = "share" | "paid" | "count";
const RANGES: { value: Range; label: string; days: number }[] = [
  { value: "30d", label: "30 days", days: 30 },
  { value: "90d", label: "3 months", days: 90 },
  { value: "12m", label: "12 months", days: 365 },
];

function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
}

function Analytics() {
  const { user } = useAuth();
  const { expenses, groups } = useExpenses();
  const me = user!;
  const cur = me.defaultCurrency;
  const [range, setRange] = useState<Range>("90d");
  const [metric, setMetric] = useState<Metric>("share");

  const data = useMemo(() => {
    const days = RANGES.find((r) => r.value === range)!.days;
    const now = new Date();
    const cutoff = new Date(now.getTime() - days * 86_400_000);
    const list = expenses.filter((e) => new Date(e.date) >= cutoff && (e.paidBy === me.id || e.splits.some((s) => s.userId === me.id)));
    const share = (e: (typeof list)[number]) => e.splits.find((s) => s.userId === me.id)?.amount ?? 0;

    // Buckets: weeks for the short ranges, months for a year. Empty buckets stay, drawn as zero.
    const monthly = range === "12m";
    const buckets: { key: string; label: string; share: number; paid: number; count: number }[] = [];
    const cursor = monthly ? new Date(now.getFullYear(), now.getMonth() - 11, 1) : startOfWeek(cutoff);
    while (cursor <= now) {
      buckets.push({
        key: cursor.toISOString().slice(0, 10),
        label: monthly
          ? cursor.toLocaleString("en-IN", { month: "short" })
          : cursor.toLocaleString("en-IN", { day: "numeric", month: "short" }),
        share: 0,
        paid: 0,
        count: 0,
      });
      if (monthly) cursor.setMonth(cursor.getMonth() + 1);
      else cursor.setDate(cursor.getDate() + 7);
    }
    const keyFor = (d: Date) => (monthly ? new Date(d.getFullYear(), d.getMonth(), 1) : startOfWeek(d)).toISOString().slice(0, 10);
    for (const e of list) {
      const b = buckets.find((x) => x.key === keyFor(new Date(e.date)));
      if (!b) continue;
      b.share += share(e);
      b.paid += e.paidBy === me.id ? e.amount : 0;
      b.count += 1;
    }

    const byCat = new Map<Category, number>();
    const byGroup = new Map<string, number>();
    for (const e of list) {
      byCat.set(e.category, (byCat.get(e.category) ?? 0) + share(e));
      const g = e.groupId ?? "none";
      byGroup.set(g, (byGroup.get(g) ?? 0) + share(e));
    }
    const totalShare = list.reduce((s, e) => s + share(e), 0);
    const totalPaid = list.reduce((s, e) => s + (e.paidBy === me.id ? e.amount : 0), 0);
    return {
      buckets,
      totalShare,
      totalPaid,
      count: list.length,
      cats: [...byCat.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]),
      groups: [...byGroup.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]),
      biggest: [...list].sort((a, b) => share(b) - share(a)).slice(0, 5).map((e) => ({ e, mine: share(e) })),
    };
  }, [expenses, me.id, range]);

  const metrics: { value: Metric; label: string; figure: string }[] = [
    { value: "share", label: "Your share", figure: formatMoneyShort(data.totalShare, cur) },
    { value: "paid", label: "You paid out", figure: formatMoneyShort(data.totalPaid, cur) },
    { value: "count", label: "Expenses", figure: String(data.count) },
  ];
  const topCat = data.cats[0];
  const groupName = (id: string) => (id === "none" ? "Outside groups" : groups.find((g) => g.id === id)?.name ?? "Deleted group");

  return (
    <>
      <PageHeader
        title="Analytics"
        finding={
          topCat
            ? `${topCat[0]} took ${Math.round((topCat[1] / data.totalShare) * 100)}% of your share in the last ${RANGES.find((r) => r.value === range)!.label}.`
            : "Once you share a few bills, this shows where your money goes."
        }
      >
        <div className="inline-flex rounded-full bg-secondary p-1" role="radiogroup" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r.value}
              role="radio"
              aria-checked={range === r.value}
              onClick={() => setRange(r.value)}
              className={cn("h-9 rounded-full px-4 text-sm font-semibold", range === r.value ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {r.label}
            </button>
          ))}
        </div>
      </PageHeader>

      <section className="rounded-[20px] bg-card p-6" aria-label="Spending over time">
        {/* KPIs are the chart's tabs: picking one swaps the series. */}
        <div role="tablist" aria-label="Measure" className="grid grid-cols-3 gap-2 sm:flex sm:gap-10">
          {metrics.map((m) => (
            <button
              key={m.value}
              role="tab"
              aria-selected={metric === m.value}
              onClick={() => setMetric(m.value)}
              className={cn("rounded-[12px] px-2 pb-3 pt-1 text-left sm:px-0", metric === m.value ? "bg-raised sm:bg-transparent" : "")}
            >
              <span className={cn("block text-sm", metric === m.value ? "font-semibold text-foreground" : "text-muted-foreground")}>{m.label}</span>
              <span className={cn("block text-2xl tracking-[-0.02em] tabular-nums sm:text-[32px]", metric === m.value ? "font-semibold" : "font-normal")}>{m.figure}</span>
              <span className={cn("mt-2 hidden h-0.5 rounded-full sm:block", metric === m.value ? "bg-foreground" : "bg-transparent")} />
            </button>
          ))}
        </div>

        {data.count === 0 ? (
          <div className="mt-6">
            <EmptyNote title="No expenses in this period">Try a longer range, or add an expense.</EmptyNote>
          </div>
        ) : (
          <div className="mt-6 h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.buckets} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} interval="preserveStartEnd" minTickGap={16} />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  width={64}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                  tickFormatter={(v: number) => (metric === "count" ? String(v) : formatMoneyShort(v, cur).replace(/\.\d+$/, ""))}
                  allowDecimals={false}
                />
                <Tooltip
                  cursor={{ fill: "var(--raised)" }}
                  contentStyle={{ background: "var(--popover)", border: "none", borderRadius: 12, boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)" }}
                  labelStyle={{ color: "var(--muted-foreground)" }}
                  formatter={(v) => [metric === "count" ? String(v) : formatMoneyShort(Number(v), cur), metrics.find((m) => m.value === metric)!.label]}
                />
                <Bar dataKey={metric} radius={[6, 6, 0, 0]} maxBarSize={36}>
                  {data.buckets.map((b, i) => (
                    // The current period carries the hue; earlier periods are its pale step.
                    <Cell key={b.key} fill={i === data.buckets.length - 1 ? "var(--expensi-light)" : "var(--chart-1)"} fillOpacity={i === data.buckets.length - 1 ? 1 : 0.45} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Where your share went">
          {data.cats.length === 0 ? (
            <EmptyNote title="Nothing to break down yet" />
          ) : (
            <ul className="grid gap-3.5">
              {data.cats.map(([cat, v]) => (
                <li key={cat} className="grid grid-cols-[7rem_1fr_6.5rem_3rem] items-center gap-3 text-sm">
                  <span>{cat}</span>
                  <span className="h-2.5 rounded-full bg-raised" aria-hidden>
                    <span className="block h-full rounded-full" style={{ width: `${(v / data.cats[0][1]) * 100}%`, background: CATEGORY_HUE[cat] }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{formatMoneyShort(v, cur)}</span>
                  <span className="text-right text-muted-foreground tabular-nums">{Math.round((v / data.totalShare) * 100)}%</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="By group">
          {data.groups.length === 0 ? (
            <EmptyNote title="Nothing to break down yet" />
          ) : (
            <ul className="grid gap-3.5">
              {data.groups.map(([id, v]) => (
                <li key={id} className="grid grid-cols-[minmax(0,10rem)_1fr_6.5rem] items-center gap-3 text-sm">
                  <span className="truncate">{groupName(id)}</span>
                  <span className="h-2.5 rounded-full bg-raised" aria-hidden>
                    <span className="block h-full rounded-full bg-foreground/70" style={{ width: `${(v / data.groups[0][1]) * 100}%` }} />
                  </span>
                  <span className="text-right font-semibold tabular-nums">{formatMoneyShort(v, cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel title="Your biggest shares" className="mt-4" href="/expenses">
        {data.biggest.length === 0 ? (
          <EmptyNote title="No expenses in this period" />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 pr-3 font-medium">Expense</th>
                <th scope="col" className="hidden py-2 pr-3 font-medium sm:table-cell">Category</th>
                <th scope="col" className="hidden py-2 pr-3 font-medium md:table-cell">Date</th>
                <th scope="col" className="hidden py-2 pr-3 text-right font-medium sm:table-cell">Total</th>
                <th scope="col" className="py-2 text-right font-medium">Your share</th>
              </tr>
            </thead>
            <tbody>
              {data.biggest.map(({ e, mine }) => (
                <tr key={e.id}>
                  <td className="py-2.5 pr-3 font-medium">{e.description}</td>
                  <td className="hidden py-2.5 pr-3 sm:table-cell">
                    <CategoryChip category={e.category} />
                  </td>
                  <td className="hidden py-2.5 pr-3 text-muted-foreground tabular-nums md:table-cell">{formatDate(e.date)}</td>
                  <td className="hidden py-2.5 pr-3 text-right tabular-nums sm:table-cell">{formatMoneyShort(e.amount, e.currency)}</td>
                  <td className="py-2.5 text-right font-semibold tabular-nums">{formatMoneyShort(mine, e.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </>
  );
}
