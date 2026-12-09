"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus, Settings } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CategoryChip, EmptyNote, Money, PersonAvatar } from "@/components/expensi/Bits";
import { AddExpenseModal } from "@/components/expensi/modals/AddExpenseModal";
import { ExpenseDetailDialog } from "@/components/expensi/modals/ExpenseDetailDialog";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { simplifyDebts } from "@/lib/debtSimplification";
import type { Group, GroupType } from "@/types";
import { cn, formatDate, formatMoneyShort } from "@/lib/utils";

export default function GroupDetailPage() {
  return (
    <AppLayout>
      <GroupDetail />
    </AppLayout>
  );
}

function GroupDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { groups, settlements, getGroupExpenses, getGroupMemberBalances, getUserName, addSettlement } = useExpenses();
  const me = user!;
  const group = groups.find((g) => g.id === id);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const expenses = useMemo(() => [...getGroupExpenses(id)].sort((a, b) => b.date.localeCompare(a.date)), [getGroupExpenses, id]);
  const memberBalances = getGroupMemberBalances(id);
  const cur = me.defaultCurrency;

  const plan = useMemo(
    () =>
      simplifyDebts(
        Object.entries(memberBalances).map(([userId, balance]) => ({ userId, name: getUserName(userId), balance })),
      ),
    [memberBalances, getUserName],
  );

  // Pairwise debts before simplification: how many separate IOUs the plan replaces.
  const rawPairs = useMemo(() => {
    const net = new Map<string, number>();
    const add = (a: string, b: string, n: number) => {
      const [x, y] = a < b ? [a, b] : [b, a];
      const k = `${x}|${y}`;
      net.set(k, (net.get(k) ?? 0) + (a < b ? n : -n));
    };
    for (const e of expenses) for (const s of e.splits) if (s.userId !== e.paidBy) add(s.userId, e.paidBy, s.amount);
    for (const s of settlements) if (s.groupId === id) add(s.toUserId, s.fromUserId, s.amount);
    return [...net.values()].filter((v) => Math.abs(v) >= 0.01).length;
  }, [expenses, settlements, id]);

  if (!group) {
    return (
      <EmptyNote title="This group no longer exists" action={<Button asChild variant="outline"><Link href="/groups">Back to groups</Link></Button>}>
        It may have been deleted.
      </EmptyNote>
    );
  }

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const rows = Object.entries(memberBalances).sort((a, b) => b[1] - a[1]);
  const maxAbs = Math.max(1, ...rows.map(([, v]) => Math.abs(v)));

  return (
    <>
      <Link href="/groups" className="mb-4 inline-flex h-9 items-center gap-1.5 rounded-full pr-3 text-sm font-semibold text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Groups
      </Link>

      <header className="flex flex-col gap-4 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-[28px] font-semibold leading-tight tracking-[-0.02em]">{group.name}</h1>
          <p className="mt-1.5 text-base text-muted-foreground">
            {group.type} · {group.members.length} members · {formatMoneyShort(total, cur)} across {expenses.length} {expenses.length === 1 ? "expense" : "expenses"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSettingsOpen(true)}>
            <Settings className="size-4" aria-hidden /> Group settings
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="size-4" aria-hidden /> Add an expense
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <section className="rounded-[20px] bg-card p-6" aria-labelledby="who-h">
          <h2 id="who-h" className="text-lg font-semibold">
            Who is ahead, who is behind
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">What each member paid for others, minus their own share, after payments. It always nets to zero.</p>
          <ul className="mt-5 grid gap-2">
            {rows.map(([uid, v]) => {
              const w = (Math.abs(v) / maxAbs) * 50;
              return (
                <li key={uid} className="grid grid-cols-[minmax(0,8rem)_1fr_6.5rem] items-center gap-3 sm:grid-cols-[minmax(0,10rem)_1fr_7.5rem]">
                  <span className="flex min-w-0 items-center gap-2">
                    <PersonAvatar id={uid} name={uid === me.id ? me.name : getUserName(uid)} size="sm" className="size-8" />
                    <span className="truncate text-sm font-medium">{getUserName(uid)}</span>
                  </span>
                  <span className="relative h-5" aria-hidden>
                    <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
                    <span
                      className="absolute top-1 h-3 rounded-full transition-[width,left] duration-500 motion-reduce:transition-none"
                      style={{ width: `${w}%`, left: v >= 0 ? "50%" : `${50 - w}%`, background: v >= 0 ? "var(--expensi-light)" : "var(--foreground)", opacity: v >= 0 ? 1 : 0.75 }}
                    />
                  </span>
                  <span className="text-right text-sm">
                    <Money amount={v} currency={cur} signed className="font-semibold" />
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* The group's signature: the whole tangle of IOUs, cleared in the fewest payments. */}
        <section className="rounded-[20px] bg-tint p-6 text-tint-ink" aria-labelledby="plan-h">
          <h2 id="plan-h" className="text-lg font-semibold">
            Settle everything in
          </h2>
          <p className="mt-1 flex items-end gap-3">
            <span className="text-[64px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{plan.length}</span>
            <span className="pb-2 text-sm">
              {plan.length === 1 ? "payment" : "payments"}, instead of {rawPairs} separate {rawPairs === 1 ? "debt" : "debts"}
            </span>
          </p>
          {plan.length === 0 ? (
            <p className="mt-5 rounded-[14px] bg-card/60 p-4 text-sm">Everyone in {group.name} is square.</p>
          ) : (
            <ol className="mt-5 grid gap-2">
              {plan.map((p) => (
                <li key={`${p.from}-${p.to}`} className="flex items-center gap-3 rounded-[14px] bg-card p-3 text-foreground">
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold">{p.fromName}</span> {p.fromName === "You" ? "pay" : "pays"} <span className="font-semibold">{p.toName === "You" ? "you" : p.toName}</span>
                    <span className="block font-semibold tabular-nums">{formatMoneyShort(p.amount, cur)}</span>
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      addSettlement({ fromUserId: p.from, toUserId: p.to, amount: Math.round(p.amount * 100) / 100, currency: cur, method: "upi", groupId: id })
                    }
                    aria-label={`Record that ${p.fromName} paid ${p.toName} ${formatMoneyShort(p.amount, cur)}`}
                  >
                    Mark paid
                  </Button>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-4 text-sm">The biggest debtor pays the biggest creditor until everyone is square, so a group of {group.members.length} never needs more than {Math.max(0, group.members.length - 1)}.</p>
        </section>
      </div>

      <section className="mt-4 rounded-[20px] bg-card p-3 sm:p-4" aria-labelledby="ex-h">
        <h2 id="ex-h" className="px-2 pb-2 pt-1 text-lg font-semibold">
          Expenses
        </h2>
        {expenses.length === 0 ? (
          <div className="p-2">
            <EmptyNote title="No expenses in this group yet" action={<Button onClick={() => setAddOpen(true)}>Add the first one</Button>} />
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-1">
            {expenses.map((e) => {
              const mine = e.splits.find((s) => s.userId === me.id)?.amount ?? 0;
              const lent = e.paidBy === me.id ? e.amount - mine : -mine;
              return (
                <li key={e.id}>
                  <button onClick={() => setOpenId(e.id)} className="flex min-h-16 w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left hover:bg-raised">
                    <span className="hidden w-24 shrink-0 text-sm text-muted-foreground tabular-nums sm:block">{formatDate(e.date)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.description}</span>
                      <span className="block truncate text-sm text-muted-foreground">
                        {getUserName(e.paidBy)} paid {formatMoneyShort(e.amount, e.currency)}
                        <span className="sm:hidden"> · {formatDate(e.date)}</span>
                      </span>
                    </span>
                    <CategoryChip category={e.category} className="hidden md:inline-flex" />
                    <span className="w-28 text-right text-sm">
                      <Money amount={lent} currency={e.currency} signed className="font-semibold" />
                      <span className="block text-xs text-muted-foreground">{Math.abs(lent) < 0.01 ? "not involved" : lent > 0 ? "you lent" : "you borrowed"}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <AddExpenseModal open={addOpen} onOpenChange={setAddOpen} groupId={id} />
      <ExpenseDetailDialog expenseId={openId} onClose={() => setOpenId(null)} />
      <GroupSettingsDialog group={group} open={settingsOpen} onOpenChange={setSettingsOpen} balances={memberBalances} />
    </>
  );
}

function GroupSettingsDialog({
  group,
  open,
  onOpenChange,
  balances,
}: {
  group: Group;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  balances: Record<string, number>;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { friends, updateGroup, deleteGroup, addGroupMember, removeGroupMember, getUserName } = useExpenses();
  const [name, setName] = useState(group.name);
  const [type, setType] = useState<GroupType>(group.type);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const outside = friends.filter((f) => !group.members.some((m) => m.userId === f.friendId));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setName(group.name);
          setType(group.type);
        }
        setConfirmDelete(false);
        setNote(null);
        onOpenChange(o);
      }}
    >
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="text-xl">Group settings</DialogTitle>
          <DialogDescription>Rename the group, change who is in it, or delete it.</DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (name.trim().length < 2) return setNote("Give the group a name.");
            if ((await updateGroup(group.id, { name: name.trim(), type })).ok) onOpenChange(false);
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="gs-name">Name</Label>
            <Input id="gs-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Kind">
            {(["Home", "Trip", "Event", "Other"] as GroupType[]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={type === t}
                onClick={() => setType(t)}
                className={cn("h-10 rounded-full px-4 text-sm font-semibold", type === t ? "bg-tint text-tint-ink" : "bg-secondary text-muted-foreground hover:text-foreground")}
              >
                {t}
              </button>
            ))}
          </div>
          <Button type="submit" className="justify-self-start">
            Save name and kind
          </Button>
        </form>

        <div>
          <h3 className="mb-2 text-sm font-semibold">Members</h3>
          <ul className="grid gap-1 rounded-[14px] bg-raised p-1.5">
            {group.members.map((m) => {
              const b = balances[m.userId] ?? 0;
              const isMe = m.userId === user?.id;
              return (
                <li key={m.userId} className="flex min-h-12 items-center gap-3 px-2">
                  <PersonAvatar id={m.userId} name={m.user.name} size="sm" className="size-8" />
                  <span className="flex-1 text-sm">{isMe ? "You" : m.user.name}</span>
                  {!isMe && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        if (Math.abs(b) >= 0.01) {
                          setNote(`${m.user.name} has an open balance of ${formatMoneyShort(Math.abs(b), user!.defaultCurrency)} here. Settle it before removing them.`);
                          return;
                        }
                        const res = await removeGroupMember(group.id, m.userId);
                        if (!res.ok) setNote(res.error);
                      }}
                    >
                      Remove
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          {outside.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {outside.map((f) => (
                <button
                  key={f.friendId}
                  type="button"
                  onClick={() => addGroupMember(group.id, f.friendId)}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-secondary pl-1 pr-3.5 text-sm font-medium text-muted-foreground hover:text-foreground"
                >
                  <PersonAvatar id={f.friendId} name={f.friend.name} size="sm" className="size-8" />
                  Add {f.friend.name.split(" ")[0]}
                </button>
              ))}
            </div>
          )}
        </div>

        {note && (
          <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
            {note}
          </p>
        )}

        {confirmDelete ? (
          <div className="rounded-[14px] bg-destructive/10 p-4" role="alert">
            <p className="font-semibold text-destructive">Delete {group.name}?</p>
            <p className="mt-1 text-sm">Its expenses and recorded payments are deleted with it, and balances are recalculated. This cannot be undone.</p>
            <div className="mt-3 flex gap-2">
              <Button
                variant="destructive"
                onClick={async () => {
                  if (!(await deleteGroup(group.id)).ok) return;
                  onOpenChange(false);
                  router.push("/groups");
                }}
              >
                Delete group
              </Button>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>
                Keep it
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="justify-self-start text-destructive hover:bg-destructive/10" onClick={() => setConfirmDelete(true)}>
            Delete this group
          </Button>
        )}
        <span className="sr-only">{getUserName(group.createdBy)} created this group.</span>
      </DialogContent>
    </Dialog>
  );
}
