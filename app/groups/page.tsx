"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Plus } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyNote, Money, PageHeader, PersonAvatar } from "@/components/expensi/Bits";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import type { GroupType } from "@/types";
import { cn, formatMoneyShort, formatRelativeDate } from "@/lib/utils";

export default function GroupsPage() {
  return (
    <AppLayout>
      <GroupsScreen />
    </AppLayout>
  );
}

const TYPES: { value: GroupType; label: string }[] = [
  { value: "Home", label: "Home" },
  { value: "Trip", label: "Trip" },
  { value: "Event", label: "Event" },
  { value: "Other", label: "Other" },
];

function GroupsScreen() {
  const { user } = useAuth();
  const { groups, getGroupExpenses, getGroupBalance } = useExpenses();
  const [createOpen, setCreateOpen] = useState(false);
  const cur = user!.defaultCurrency;

  const withStats = groups
    .map((g) => {
      const ex = getGroupExpenses(g.id);
      const last = ex.reduce((d, e) => (e.date > d ? e.date : d), g.createdAt);
      return { g, total: ex.reduce((s, e) => s + e.amount, 0), count: ex.length, balance: getGroupBalance(g.id), last };
    })
    .sort((a, b) => b.last.localeCompare(a.last));
  const openCount = withStats.filter((x) => Math.abs(x.balance) >= 0.01).length;

  return (
    <>
      <PageHeader
        title="Groups"
        finding={
          groups.length === 0
            ? "A group keeps a flat, a trip or a team lunch in one ledger."
            : `${groups.length} ${groups.length === 1 ? "group" : "groups"}, ${openCount} with an open balance for you.`
        }
      >
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden /> New group
        </Button>
      </PageHeader>

      {groups.length === 0 ? (
        <EmptyNote title="No groups yet" action={<Button onClick={() => setCreateOpen(true)}>Create a group</Button>}>
          Name it, add the friends in it, and every expense you add there is split between them.
        </EmptyNote>
      ) : (
        <ul className="grid grid-cols-1 gap-3">
          {withStats.map(({ g, total, count, balance, last }) => (
            <li key={g.id}>
              <Link
                href={`/groups/${g.id}`}
                className="grid gap-4 rounded-[20px] bg-card p-5 transition-colors hover:bg-raised sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-8 sm:p-6"
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-lg font-semibold">{g.name}</span>
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{g.type}</span>
                  </span>
                  <span className="mt-2 flex items-center gap-3">
                    <span className="flex -space-x-2" aria-hidden>
                      {g.members.slice(0, 5).map((m) => (
                        <PersonAvatar key={m.userId} id={m.userId} name={m.user.name} size="sm" className="size-8 ring-2 ring-card" />
                      ))}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {g.members.length} members · active {formatRelativeDate(last).toLowerCase()}
                    </span>
                  </span>
                </span>
                <span className="sm:text-right">
                  <span className="block text-sm text-muted-foreground">
                    {count} {count === 1 ? "expense" : "expenses"}
                  </span>
                  <span className="block text-lg font-semibold tabular-nums">{formatMoneyShort(total, cur)}</span>
                </span>
                <span className="sm:w-40 sm:text-right">
                  <span className="block text-sm text-muted-foreground">{Math.abs(balance) < 0.01 ? "You are settled" : balance > 0 ? "Owed to you" : "You owe"}</span>
                  <Money amount={balance} currency={cur} signed className="text-lg font-semibold" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}

function CreateGroupDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const { friends, addGroup } = useExpenses();
  const [name, setName] = useState("");
  const [type, setType] = useState<GroupType>("Home");
  const [members, setMembers] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const close = (o: boolean) => {
    if (!o) {
      setName("");
      setType("Home");
      setMembers([]);
      setError(null);
    }
    onOpenChange(o);
  };

  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setError("Give the group a name.");
    if (members.length === 0) return setError("Add at least one friend to the group.");
    setBusy(true);
    const res = await addGroup(name.trim(), type, members);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    close(false);
    if (res.id) router.push(`/groups/${res.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="text-xl">New group</DialogTitle>
          <DialogDescription>Everything added to the group is split between its members.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="gr-name">Name</Label>
            <Input id="gr-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Flat 3A, Goa trip, Friday lunch" autoFocus />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Kind</legend>
            <div className="flex flex-wrap gap-2">
              {TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  aria-pressed={type === t.value}
                  onClick={() => setType(t.value)}
                  className={cn("h-10 rounded-full px-4 text-sm font-semibold", type === t.value ? "bg-tint text-tint-ink" : "bg-secondary text-muted-foreground hover:text-foreground")}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Members</legend>
            {friends.length === 0 ? (
              <p className="rounded-[14px] bg-raised p-4 text-sm">
                Add friends first, then put them in a group.{" "}
                <Link href="/friends" className="font-semibold text-expensi underline underline-offset-4">
                  Go to friends
                </Link>
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {friends.map((f) => {
                  const on = members.includes(f.friendId);
                  return (
                    <button
                      key={f.friendId}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setMembers((p) => (on ? p.filter((x) => x !== f.friendId) : [...p, f.friendId]))}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full pl-1 pr-3.5 text-sm font-medium",
                        on ? "bg-tint text-tint-ink" : "bg-secondary text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <PersonAvatar id={f.friendId} name={f.friend.name} size="sm" className="size-8" />
                      {f.friend.name}
                      {on && <Check className="size-4" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            )}
          </fieldset>
          {error && (
            <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create group"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
