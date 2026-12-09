"use client";

import { useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Search, Share2, UserPlus } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyNote, Money, PageHeader, PersonAvatar } from "@/components/expensi/Bits";
import { AddExpenseModal } from "@/components/expensi/modals/AddExpenseModal";
import { SettleUpModal } from "@/components/expensi/modals/SettleUpModal";
import { useToast } from "@/components/expensi/ToastProvider";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import type { Friend, User } from "@/types";
import { formatMoneyShort, generateId } from "@/lib/utils";

export default function FriendsPage() {
  return (
    <AppLayout>
      <FriendsScreen />
    </AppLayout>
  );
}

function FriendsScreen() {
  const { user } = useAuth();
  const { friends, balances, removeFriend } = useExpenses();
  const { addToast } = useToast();
  const me = user!;
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settleWith, setSettleWith] = useState<string | null>(null);
  const [expenseWith, setExpenseWith] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Friend | null>(null);

  const bal = (f: Friend) => balances.friendBalances[f.friendId] ?? 0;
  const visible = friends.filter((f) => `${f.friend.name} ${f.friend.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  const sections = [
    { title: "Owe you", list: visible.filter((f) => bal(f) >= 0.01).sort((a, b) => bal(b) - bal(a)) },
    { title: "You owe", list: visible.filter((f) => bal(f) <= -0.01).sort((a, b) => bal(a) - bal(b)) },
    { title: "Settled up", list: visible.filter((f) => Math.abs(bal(f)) < 0.01).sort((a, b) => a.friend.name.localeCompare(b.friend.name)) },
  ].filter((s) => s.list.length > 0);

  const owing = friends.filter((f) => bal(f) >= 0.01).length;

  return (
    <>
      <PageHeader
        title="Friends"
        finding={
          friends.length === 0
            ? "Add the people you share bills with."
            : `${friends.length} ${friends.length === 1 ? "friend" : "friends"}. ${owing} ${owing === 1 ? "owes" : "owe"} you a total of ${formatMoneyShort(balances.totalOwed, me.defaultCurrency)}.`
        }
      >
        <Button variant="outline" onClick={() => setInviteOpen(true)}>
          <Share2 className="size-4" aria-hidden /> Invite
        </Button>
        <Button onClick={() => setAddOpen(true)}>
          <UserPlus className="size-4" aria-hidden /> Add a friend
        </Button>
      </PageHeader>

      {friends.length > 0 && (
        <div className="relative mb-4 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search friends" placeholder="Search by name or email" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-10" />
        </div>
      )}

      {friends.length === 0 ? (
        <EmptyNote title="No friends yet" action={<Button onClick={() => setAddOpen(true)}>Add a friend</Button>}>
          Add someone by email. If they are not on Expensi yet you can still split bills with them.
        </EmptyNote>
      ) : sections.length === 0 ? (
        <EmptyNote title={`No one matches "${query}"`} action={<Button variant="outline" onClick={() => setQuery("")}>Clear search</Button>} />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {sections.map((s) => (
            <section key={s.title} className="rounded-[20px] bg-card p-3 sm:p-4" aria-labelledby={`sec-${s.title}`}>
              <h2 id={`sec-${s.title}`} className="px-2 pb-2 pt-1 text-lg font-semibold">
                {s.title} <span className="text-base font-normal text-muted-foreground">{s.list.length}</span>
              </h2>
              <ul className="grid grid-cols-1 gap-1">
                {s.list.map((f) => {
                  const v = bal(f);
                  return (
                    <li key={f.id} className="flex min-h-16 items-center gap-3 rounded-[14px] px-2 py-2 hover:bg-raised">
                      <Link href={`/friends/${f.friendId}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <PersonAvatar id={f.friendId} name={f.friend.name} />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{f.friend.name}</span>
                          <span className="block truncate text-sm text-muted-foreground">{f.friend.email || "Not on Expensi yet"}</span>
                        </span>
                      </Link>
                      <span className="text-right text-sm">
                        <Money amount={v} currency={me.defaultCurrency} signed className="font-semibold" />
                        <span className="block text-xs text-muted-foreground">{Math.abs(v) < 0.01 ? "all square" : v > 0 ? "owes you" : "you owe"}</span>
                      </span>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${f.friend.name}`}>
                            <MoreHorizontal className="size-4" aria-hidden />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem asChild>
                            <Link href={`/friends/${f.friendId}`}>View history</Link>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setExpenseWith(f.friendId)}>Add an expense together</DropdownMenuItem>
                          <DropdownMenuItem disabled={Math.abs(v) < 0.01} onClick={() => setSettleWith(f.friendId)}>
                            Settle up
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onClick={() => setRemoving(f)}>
                            Remove friend
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      <AddFriendDialog open={addOpen} onOpenChange={setAddOpen} />
      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} onCopied={() => addToast({ title: "Invite link copied", type: "success" })} />
      <SettleUpModal open={settleWith !== null} onOpenChange={(o) => !o && setSettleWith(null)} personId={settleWith ?? undefined} />
      <AddExpenseModal open={expenseWith !== null} onOpenChange={(o) => !o && setExpenseWith(null)} friendId={expenseWith ?? undefined} />

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent className="sm:max-w-[440px]">
          {removing && (
            <>
              <DialogHeader>
                <DialogTitle>Remove {removing.friend.name}?</DialogTitle>
                <DialogDescription>
                  {Math.abs(bal(removing)) >= 0.01
                    ? `You still have an open balance of ${formatMoneyShort(Math.abs(bal(removing)), me.defaultCurrency)}. Shared expenses stay, but ${removing.friend.name} leaves your friends list.`
                    : `Shared expenses stay in your history; ${removing.friend.name} leaves your friends list.`}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={() => setRemoving(null)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    removeFriend(removing.friendId);
                    setRemoving(null);
                  }}
                >
                  Remove
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function AddFriendDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { addFriend, friends } = useExpenses();
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setName("");
      setEmail("");
      setError(null);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const addr = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr)) return setError("Enter a valid email address.");
    if (addr === user?.email) return setError("That is your own email.");
    if (friends.some((f) => f.friend.email === addr)) return setError("They are already in your friends list.");

    setBusy(true);
    const res = await fetch(`/api/users/lookup?email=${encodeURIComponent(addr)}`).catch(() => null);
    setBusy(false);
    let friend: User | null = null;
    if (res?.ok) {
      friend = (await res.json()).user as User;
    } else if (res?.status === 404) {
      // Not on Expensi: keep them as a contact so bills can still be split with them.
      if (name.trim().length < 2) return setError("They are not on Expensi yet. Add their name to keep them as a contact.");
      friend = { id: `contact-${generateId()}`, name: name.trim(), email: addr, defaultCurrency: user!.defaultCurrency, createdAt: new Date().toISOString() };
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      return setError(data.error ?? "Could not reach the server. Try again.");
    }
    if (addFriend(friend)) close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-xl">Add a friend</DialogTitle>
          <DialogDescription>We look them up by email. People not on Expensi yet are kept as contacts.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="fr-email">Email</Label>
            <Input id="fr-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="fr-name">Name</Label>
            <Input id="fr-name" value={name} onChange={(e) => setName(e.target.value)} aria-describedby="fr-name-hint" />
            <p id="fr-name-hint" className="text-sm text-muted-foreground">
              Needed only if they do not have an account.
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => close(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Looking them up…" : "Add friend"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InviteDialog({ open, onOpenChange, onCopied }: { open: boolean; onOpenChange: (o: boolean) => void; onCopied: () => void }) {
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/login?mode=signup`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      onCopied();
    } catch {
      // Clipboard blocked: the field below is selectable instead.
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Join me on Expensi", text: "Let's split our bills on Expensi.", url: link });
        return;
      } catch {
        return; // dismissed
      }
    }
    await copy();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="text-xl">Invite someone</DialogTitle>
          <DialogDescription>Send them this link. Once they sign up, add them by their email.</DialogDescription>
        </DialogHeader>
        <Input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={copy}>
            Copy link
          </Button>
          <Button onClick={share}>Share</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
