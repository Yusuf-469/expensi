"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import type { Settlement } from "@/types";
import { cn, formatCurrency } from "@/lib/utils";
import { PersonAvatar } from "../Bits";

interface SettleUpModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselect the person to settle with. */
  personId?: string;
  groupId?: string;
}

const METHODS: { value: Settlement["method"]; label: string }[] = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "bank", label: "Bank transfer" },
  { value: "card", label: "Card" },
];

export function SettleUpModal(props: SettleUpModalProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">{props.open && <SettleForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function SettleForm({ onOpenChange, personId, groupId }: SettleUpModalProps) {
  const { user } = useAuth();
  const { balances, addSettlement, getUserName } = useExpenses();
  const currency = user!.defaultCurrency;

  const open = Object.entries(balances.friendBalances)
    .filter(([, v]) => Math.abs(v) >= 0.01)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));

  const [who, setWho] = useState(personId && open.some(([id]) => id === personId) ? personId : open[0]?.[0] ?? "");
  const balance = balances.friendBalances[who] ?? 0;
  const [amount, setAmount] = useState(Math.abs(balance) >= 0.01 ? Math.abs(balance).toFixed(2) : "");
  const [method, setMethod] = useState<Settlement["method"]>("upi");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Negative balance: you owe them, so you pay. Positive: they owe you, so you record their payment.
  const youPay = balance < 0;
  const name = who ? getUserName(who) : "";

  const pick = (id: string) => {
    setWho(id);
    setAmount(Math.abs(balances.friendBalances[id] ?? 0).toFixed(2));
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(amount) * 100) / 100;
    if (!who) return setError("Choose who you are settling with.");
    if (!(n > 0)) return setError("Enter an amount above zero.");
    if (n - Math.abs(balance) > 0.005) return setError(`That is more than the ${formatCurrency(Math.abs(balance), currency)} outstanding.`);
    setSaving(true);
    const res = await addSettlement({
      fromUserId: youPay ? user!.id : who,
      toUserId: youPay ? who : user!.id,
      amount: n,
      currency,
      method,
      groupId,
      notes: notes.trim() || undefined,
    });
    setSaving(false);
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">Settle up</DialogTitle>
        <DialogDescription>Record a payment made outside Expensi, by UPI, cash or bank transfer.</DialogDescription>
      </DialogHeader>

      {open.length === 0 ? (
        <div className="rounded-[14px] bg-raised px-5 py-8 text-center">
          <p className="font-semibold">Everyone is square</p>
          <p className="mt-1 text-sm text-muted-foreground">Nobody owes you and you owe nobody. Nothing to settle.</p>
          <Button className="mt-4" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">With</legend>
            <div className="grid max-h-[220px] gap-1 overflow-y-auto rounded-[14px] bg-raised p-1.5">
              {open.map(([id, v]) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => pick(id)}
                  aria-pressed={who === id}
                  className={cn(
                    "flex min-h-12 items-center gap-3 rounded-[10px] px-2.5 text-left",
                    who === id ? "bg-card font-semibold" : "hover:bg-card/60",
                  )}
                >
                  <PersonAvatar id={id} name={getUserName(id)} size="sm" className="size-8" />
                  <span className="flex-1">{getUserName(id)}</span>
                  <span className={cn("text-sm tabular-nums", v > 0 ? "text-positive" : "")}>
                    {v > 0 ? `owes you ${formatCurrency(v, currency)}` : `you owe ${formatCurrency(-v, currency)}`}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-2">
            <Label htmlFor="st-amount">{youPay ? `You paid ${name}` : `${name} paid you`}</Label>
            <Input id="st-amount" inputMode="decimal" className="tabular-nums" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">How</legend>
            <div className="flex flex-wrap gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.value}
                  type="button"
                  aria-pressed={method === m.value}
                  onClick={() => setMethod(m.value)}
                  className={cn(
                    "h-10 rounded-full px-4 text-sm font-semibold",
                    method === m.value ? "bg-tint text-tint-ink" : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-2">
            <Label htmlFor="st-notes">Note</Label>
            <Input id="st-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={200} placeholder="Optional, e.g. UPI reference" />
          </div>

          {error && (
            <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Record payment"}</Button>
          </div>
        </form>
      )}
    </>
  );
}
