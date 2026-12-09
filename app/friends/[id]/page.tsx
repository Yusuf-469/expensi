"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, Plus } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { CategoryChip, EmptyNote, Money, PersonAvatar } from "@/components/expensi/Bits";
import { AddExpenseModal } from "@/components/expensi/modals/AddExpenseModal";
import { ExpenseDetailDialog } from "@/components/expensi/modals/ExpenseDetailDialog";
import { SettleUpModal } from "@/components/expensi/modals/SettleUpModal";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { formatDate, formatMoneyShort } from "@/lib/utils";

export default function FriendDetailPage() {
  return (
    <AppLayout>
      <FriendDetail />
    </AppLayout>
  );
}

type Row =
  | { kind: "expense"; id: string; date: string; title: string; sub: string; effect: number; category: import("@/types").Category }
  | { kind: "payment"; id: string; date: string; title: string; sub: string; effect: number };

function FriendDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { friends, settlements, getFriendExpenses, getFriendBalance, getUserName, groups } = useExpenses();
  const me = user!;
  const friend = friends.find((f) => f.friendId === id);
  const [addOpen, setAddOpen] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const balance = getFriendBalance(id);
  const shared = getFriendExpenses(id);
  const name = friend?.friend.name ?? getUserName(id);
  const cur = me.defaultCurrency;

  // One timeline of everything between you two: each row's effect on the balance between you.
  const rows = useMemo<Row[]>(() => {
    const ex: Row[] = shared.map((e) => {
      const effect =
        e.paidBy === me.id ? e.splits.find((s) => s.userId === id)?.amount ?? 0 : -(e.splits.find((s) => s.userId === me.id)?.amount ?? 0);
      const g = groups.find((x) => x.id === e.groupId)?.name;
      return {
        kind: "expense",
        id: e.id,
        date: e.date,
        title: e.description,
        sub: `${e.paidBy === me.id ? "You" : name} paid ${formatMoneyShort(e.amount, e.currency)}${g ? ` · ${g}` : ""}`,
        effect,
        category: e.category,
      };
    });
    const pay: Row[] = settlements
      .filter((s) => (s.fromUserId === me.id && s.toUserId === id) || (s.fromUserId === id && s.toUserId === me.id))
      .map((s) => ({
        kind: "payment",
        id: s.id,
        date: s.createdAt,
        title: s.fromUserId === me.id ? `You paid ${name}` : `${name} paid you`,
        sub: `By ${s.method.toUpperCase() === "UPI" ? "UPI" : s.method}${s.notes ? ` · ${s.notes}` : ""}`,
        effect: s.fromUserId === me.id ? s.amount : -s.amount,
      }));
    return [...ex, ...pay].sort((a, b) => b.date.localeCompare(a.date));
  }, [shared, settlements, me.id, id, name, groups]);

  if (!friend && rows.length === 0) {
    return (
      <EmptyNote title="This person is not in your friends list" action={<Button asChild variant="outline"><Link href="/friends">Back to friends</Link></Button>}>
        They may have been removed. Shared expenses with them still appear under Expenses.
      </EmptyNote>
    );
  }

  return (
    <>
      <Link href="/friends" className="mb-4 inline-flex h-9 items-center gap-1.5 rounded-full pr-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Friends
      </Link>

      <section className="grid gap-6 rounded-[20px] bg-card p-6 sm:p-8 md:grid-cols-[1fr_auto] md:items-end">
        <div className="flex items-center gap-4">
          <PersonAvatar id={id} name={name} size="lg" />
          <div className="min-w-0">
            <h1 className="truncate text-[28px] font-semibold leading-tight tracking-[-0.02em]">{name}</h1>
            <p className="truncate text-muted-foreground">{friend?.friend.email || "Not on Expensi yet"}</p>
          </div>
        </div>
        <div className="md:text-right">
          <p className="text-sm text-muted-foreground">{Math.abs(balance) < 0.01 ? "You are all square" : balance > 0 ? `${name.split(" ")[0]} owes you` : `You owe ${name.split(" ")[0]}`}</p>
          <p className="text-[40px] font-semibold leading-none tracking-[-0.03em]">
            <Money amount={Math.abs(balance)} currency={cur} className={balance > 0 ? "text-positive" : undefined} />
          </p>
        </div>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="size-4" aria-hidden /> Add an expense together
          </Button>
          <Button variant="outline" onClick={() => setSettleOpen(true)} disabled={Math.abs(balance) < 0.01}>
            <ArrowRightLeft className="size-4" aria-hidden /> Settle up
          </Button>
        </div>
      </section>

      <section className="mt-4 rounded-[20px] bg-card p-3 sm:p-4" aria-labelledby="hist-h">
        <h2 id="hist-h" className="px-2 pb-2 pt-1 text-lg font-semibold">
          Between you two
        </h2>
        {rows.length === 0 ? (
          <div className="p-2">
            <EmptyNote title="Nothing shared yet">Add an expense together and it shows here with its effect on your balance.</EmptyNote>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-1">
            {rows.map((r) => {
              const inner = (
                <>
                  <span className="w-24 shrink-0 text-sm text-muted-foreground tabular-nums">{formatDate(r.date)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{r.title}</span>
                    <span className="block truncate text-sm text-muted-foreground">{r.sub}</span>
                  </span>
                  {r.kind === "expense" ? (
                    <CategoryChip category={r.category} className="hidden sm:inline-flex" />
                  ) : (
                    <span className="hidden h-6 items-center rounded-full bg-tint px-2.5 text-xs font-semibold text-tint-ink sm:inline-flex">Payment</span>
                  )}
                  <span className="w-28 text-right text-sm">
                    <Money amount={r.effect} currency={cur} signed className="font-semibold" />
                  </span>
                </>
              );
              return (
                <li key={r.id}>
                  {r.kind === "expense" ? (
                    <button onClick={() => setOpenId(r.id)} className="flex min-h-16 w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left hover:bg-raised">
                      {inner}
                    </button>
                  ) : (
                    <div className="flex min-h-16 items-center gap-3 px-2 py-2">{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AddExpenseModal open={addOpen} onOpenChange={setAddOpen} friendId={id} />
      <SettleUpModal open={settleOpen} onOpenChange={setSettleOpen} personId={id} />
      <ExpenseDetailDialog expenseId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
