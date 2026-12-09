"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Plus } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { CategoryChip, EmptyNote, Money, PageHeader, Panel, PersonAvatar } from "@/components/expensi/Bits";
import { AddExpenseModal } from "@/components/expensi/modals/AddExpenseModal";
import { SettleUpModal } from "@/components/expensi/modals/SettleUpModal";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { CATEGORY_HUE, formatMoneyShort, formatRelativeDate } from "@/lib/utils";
import type { Category } from "@/types";

export default function DashboardPage() {
  return (
    <AppLayout>
      <Overview />
    </AppLayout>
  );
}

function Overview() {
  const { user } = useAuth();
  const { balances, expenses, groups, activities, getUserName, getGroupBalance } = useExpenses();
  const [addOpen, setAddOpen] = useState(false);
  const [settleWith, setSettleWith] = useState<string | null>(null);
  const me = user!;
  const cur = balances.currency;

  const people = Object.entries(balances.friendBalances)
    .filter(([, v]) => Math.abs(v) >= 0.01)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const maxAbs = Math.max(1, ...people.map(([, v]) => Math.abs(v)));

  // Your own share of this month's spending, by category.
  const month = useMemo(() => {
    const now = new Date();
    const byCat = new Map<Category, number>();
    for (const e of expenses) {
      const d = new Date(e.date);
      if (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) continue;
      const mine = e.splits.find((s) => s.userId === me.id)?.amount ?? 0;
      if (mine > 0) byCat.set(e.category, (byCat.get(e.category) ?? 0) + mine);
    }
    const rows = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
    return { rows, total: rows.reduce((s, [, v]) => s + v, 0), label: now.toLocaleString("en-IN", { month: "long" }) };
  }, [expenses, me.id]);

  const top = people[0];
  const finding = !top
    ? "You are all square. Add an expense when you next share a bill."
    : top[1] > 0
      ? `${getUserName(top[0])} owes you ${formatMoneyShort(top[1], cur)}, the most of anyone.`
      : `You owe ${getUserName(top[0])} ${formatMoneyShort(-top[1], cur)}, your largest open balance.`;

  const firstName = me.name.split(" ")[0];

  return (
    <>
      <PageHeader title={`Hello, ${firstName}`} finding={finding}>
        <Button variant="outline" onClick={() => setSettleWith(top?.[0] ?? "")}>
          <ArrowRightLeft className="size-4" aria-hidden /> Settle up
        </Button>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" aria-hidden /> Add an expense
        </Button>
      </PageHeader>

      {/* The screen's answer: where you stand overall, and with whom. */}
      <section className="grid gap-8 rounded-[20px] bg-card p-6 sm:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" aria-labelledby="net-h">
        <div>
          <h2 id="net-h" className="text-base text-muted-foreground">
            Overall, {balances.netBalance >= 0 ? "you are owed" : "you owe"}
          </h2>
          <p className="mt-2 text-[44px] font-semibold leading-none tracking-[-0.03em] sm:text-[56px]">
            <Money amount={Math.abs(balances.netBalance)} currency={cur} className={balances.netBalance > 0 ? "text-positive" : undefined} />
          </p>
          <dl className="mt-6 grid max-w-sm grid-cols-2 gap-3">
            <div className="rounded-[14px] bg-tint p-4 text-tint-ink">
              <dt className="text-sm">Owed to you</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{formatMoneyShort(balances.totalOwed, cur)}</dd>
            </div>
            <div className="rounded-[14px] bg-raised p-4">
              <dt className="text-sm text-muted-foreground">You owe</dt>
              <dd className="mt-1 text-xl font-semibold tabular-nums">{formatMoneyShort(balances.totalOwe, cur)}</dd>
            </div>
          </dl>
        </div>

        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Balances by person</h2>
            <span className="text-sm text-muted-foreground">
              {people.length} open {people.length === 1 ? "balance" : "balances"}
            </span>
          </div>
          {people.length === 0 ? (
            <EmptyNote title="No open balances">When someone pays for something you share, it shows up here.</EmptyNote>
          ) : (
            <ul className="grid grid-cols-1 gap-1">
              {people.slice(0, 6).map(([id, v]) => {
                const w = (Math.abs(v) / maxAbs) * 100;
                return (
                  <li key={id}>
                    <button
                      onClick={() => setSettleWith(id)}
                      className="grid w-full grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-raised sm:grid-cols-[minmax(0,11rem)_1fr_7.5rem]"
                      aria-label={`${getUserName(id)}: ${v > 0 ? "owes you" : "you owe"} ${formatMoneyShort(Math.abs(v), cur)}. Settle up`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PersonAvatar id={id} name={getUserName(id)} size="sm" className="size-8" />
                        <span className="truncate text-sm font-medium">{getUserName(id)}</span>
                      </span>
                      {/* Diverging bar: owed to you grows right in green, what you owe grows left in ink. */}
                      <span className="relative hidden h-3 sm:block" aria-hidden>
                        <span className="absolute inset-y-[-4px] left-1/2 w-px bg-border" />
                        <span
                          className="absolute top-0 h-3 rounded-full"
                          style={{
                            width: `${w / 2}%`,
                            left: v > 0 ? "50%" : `${50 - w / 2}%`,
                            background: v > 0 ? "var(--expensi-light)" : "var(--foreground)",
                            opacity: v > 0 ? 1 : 0.75,
                          }}
                        />
                      </span>
                      <span className="text-right text-sm">
                        <Money amount={v} currency={cur} signed className="font-semibold" />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {people.length > 6 && (
            <Link href="/friends" className="mt-2 inline-block text-sm font-semibold text-expensi hover:underline">
              See all {people.length} balances
            </Link>
          )}
        </div>
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Your groups" href="/groups">
          {groups.length === 0 ? (
            <EmptyNote title="No groups yet" action={<Button asChild size="sm"><Link href="/groups">Create a group</Link></Button>}>
              Groups keep a flat, a trip or an office lunch in one place.
            </EmptyNote>
          ) : (
            <ul className="grid grid-cols-1 gap-1">
              {groups.slice(0, 4).map((g) => {
                const b = getGroupBalance(g.id);
                return (
                  <li key={g.id}>
                    <Link href={`/groups/${g.id}`} className="flex min-h-14 items-center gap-3 rounded-[12px] px-2 py-2 hover:bg-raised">
                      <span className="flex -space-x-2" aria-hidden>
                        {g.members.slice(0, 3).map((m) => (
                          <PersonAvatar key={m.userId} id={m.userId} name={m.user.name} size="sm" className="size-8 ring-2 ring-card" />
                        ))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{g.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          {g.members.length} members · {g.type}
                        </span>
                      </span>
                      <span className="text-right text-sm">
                        <Money amount={b} currency={cur} signed className="font-semibold" />
                        <span className="block text-xs text-muted-foreground">{Math.abs(b) < 0.01 ? "settled" : b > 0 ? "owed to you" : "you owe"}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Latest expenses" href="/expenses">
          {expenses.length === 0 ? (
            <EmptyNote title="Nothing added yet" action={<Button size="sm" onClick={() => setAddOpen(true)}>Add an expense</Button>}>
              Add the first bill you shared and Expensi works out who owes what.
            </EmptyNote>
          ) : (
            <ul className="grid grid-cols-1 gap-1">
              {[...expenses]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 5)
                .map((e) => {
                  const mine = e.splits.find((s) => s.userId === me.id)?.amount ?? 0;
                  const lent = e.paidBy === me.id ? e.amount - mine : -mine;
                  return (
                    <li key={e.id} className="flex min-h-14 items-center gap-3 rounded-[12px] px-2 py-2">
                      <CategoryChip category={e.category} className="hidden w-[108px] justify-center sm:inline-flex" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{e.description}</span>
                        <span className="block text-sm text-muted-foreground">
                          {e.paidBy === me.id ? "You" : getUserName(e.paidBy)} paid {formatMoneyShort(e.amount, e.currency)} · {formatRelativeDate(e.date)}
                        </span>
                      </span>
                      <span className="text-right text-sm">
                        <Money amount={lent} currency={e.currency} signed className="font-semibold" />
                        <span className="block text-xs text-muted-foreground">{Math.abs(lent) < 0.01 ? "not involved" : lent > 0 ? "you lent" : "you borrowed"}</span>
                      </span>
                    </li>
                  );
                })}
            </ul>
          )}
        </Panel>

        <Panel title={`Your share in ${month.label}`} href="/analytics">
          {month.rows.length === 0 ? (
            <EmptyNote title={`No spending in ${month.label} yet`}>Your share of each bill this month will be broken down here.</EmptyNote>
          ) : (
            <>
              <p className="-mt-1 mb-4 text-3xl font-semibold tracking-[-0.02em] tabular-nums">{formatMoneyShort(month.total, cur)}</p>
              <ul className="grid grid-cols-1 gap-3">
                {month.rows.slice(0, 5).map(([cat, v]) => (
                  <li key={cat} className="grid grid-cols-[6.5rem_1fr_6rem] items-center gap-3 text-sm">
                    <span>{cat}</span>
                    <span className="h-2.5 rounded-full bg-raised" aria-hidden>
                      <span className="block h-full rounded-full" style={{ width: `${(v / month.rows[0][1]) * 100}%`, background: CATEGORY_HUE[cat] }} />
                    </span>
                    <span className="text-right font-semibold tabular-nums">{formatMoneyShort(v, cur)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>

        <Panel title="Recent activity" href="/activity">
          {activities.length === 0 ? (
            <EmptyNote title="Quiet so far">Expenses, payments and new groups will be listed here as they happen.</EmptyNote>
          ) : (
            <ul className="grid grid-cols-1 gap-1">
              {activities.slice(0, 5).map((a) => (
                <li key={a.id} className="flex min-h-12 items-center gap-3 px-2 py-1.5">
                  <PersonAvatar id={a.userId} name={a.user.name} size="sm" className="size-8" />
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{a.userId === me.id ? "You" : a.user.name}</span> {a.description}
                    <span className="block text-xs text-muted-foreground">{formatRelativeDate(a.createdAt)}</span>
                  </span>
                  {a.metadata?.amount !== undefined && (
                    <span className="text-sm font-semibold tabular-nums">{formatMoneyShort(a.metadata.amount, a.metadata.currency ?? cur)}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <AddExpenseModal open={addOpen} onOpenChange={setAddOpen} />
      <SettleUpModal open={settleWith !== null} onOpenChange={(o) => !o && setSettleWith(null)} personId={settleWith ?? undefined} />
    </>
  );
}
