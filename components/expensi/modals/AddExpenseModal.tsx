"use client";

import { useMemo, useState } from "react";
import { Check } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { CATEGORIES, CURRENCIES, type Category, type CurrencyCode, type Expense, type SplitMethod } from "@/types";
import { computeSplits } from "@/lib/splits";
import { cn, formatCurrency } from "@/lib/utils";
import { PersonAvatar } from "../Bits";

interface AddExpenseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId?: string;
  friendId?: string;
  /** Pass an expense to edit it instead of adding a new one. */
  expense?: Expense;
}

const NO_GROUP = "none";
const METHODS: { value: SplitMethod; label: string }[] = [
  { value: "equal", label: "Equally" },
  { value: "exact", label: "Exact amounts" },
  { value: "percentage", label: "Percentages" },
  { value: "shares", label: "Shares" },
];
const today = () => new Date().toISOString().slice(0, 10);

export function AddExpenseModal(props: AddExpenseModalProps) {
  // Remount the form each time it opens, so it always starts from the right values.
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-[640px]">
        {props.open && <ExpenseForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function ExpenseForm({ onOpenChange, groupId, friendId, expense }: AddExpenseModalProps) {
  const { user } = useAuth();
  const { addExpense, updateExpense, friends, groups } = useExpenses();
  const me = user!;

  const initialGroup = expense?.groupId ?? groupId ?? NO_GROUP;
  const [description, setDescription] = useState(expense?.description ?? "");
  const [amount, setAmount] = useState(expense ? String(expense.amount) : "");
  const [currency, setCurrency] = useState<CurrencyCode>(expense?.currency ?? me.defaultCurrency);
  const [category, setCategory] = useState<Category>(expense?.category ?? "Food");
  const [date, setDate] = useState(expense ? expense.date.slice(0, 10) : today());
  const [group, setGroup] = useState(initialGroup);
  const [paidBy, setPaidBy] = useState(expense?.paidBy ?? me.id);
  const [method, setMethod] = useState<SplitMethod>(expense?.splitMethod ?? "equal");
  const [isRecurring, setIsRecurring] = useState(expense?.isRecurring ?? false);
  const [frequency, setFrequency] = useState<NonNullable<Expense["recurringFrequency"]>>(expense?.recurringFrequency ?? "monthly");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [touched, setTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  // Who can be part of this expense: the group's members, or you and your friends.
  const candidates = useMemo(() => {
    const g = groups.find((x) => x.id === group);
    if (g) return g.members.map((m) => ({ id: m.userId, name: m.userId === me.id ? "You" : m.user.name }));
    return [{ id: me.id, name: "You" }, ...friends.map((f) => ({ id: f.friendId, name: f.friend.name }))];
  }, [group, groups, friends, me.id]);

  const [selected, setSelected] = useState<string[]>(() => {
    if (expense) return expense.splits.map((s) => s.userId);
    const g = groups.find((x) => x.id === initialGroup);
    if (g) return g.members.map((m) => m.userId);
    return friendId ? [me.id, friendId] : [me.id];
  });
  const [inputs, setInputs] = useState<Record<string, number>>(() => {
    if (!expense) return {};
    return Object.fromEntries(
      expense.splits.map((s) => [s.userId, expense.splitMethod === "percentage" ? s.percentage ?? 0 : expense.splitMethod === "shares" ? s.shares ?? 1 : s.amount]),
    );
  });

  const chooseGroup = (value: string) => {
    setGroup(value);
    const g = groups.find((x) => x.id === value);
    const ids = g ? g.members.map((m) => m.userId) : [me.id];
    setSelected(ids);
    if (!ids.includes(paidBy)) setPaidBy(me.id);
  };

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const amountNum = Number(amount.replace(/,/g, ""));
  const participants = candidates.filter((c) => selected.includes(c.id));
  const { splits, error: splitError } = computeSplits(method, amountNum, participants.map((p) => p.id), inputs, paidBy);
  const onlyPayer = participants.length === 1 && participants[0].id === paidBy;

  const problems = [
    !description.trim() && "Add a description.",
    !(amountNum > 0) && "Enter an amount above zero.",
    amountNum > 10_000_000 && "That amount is too large.",
    !date && "Pick a date.",
    onlyPayer && "Add at least one other person, or this is not a shared expense.",
    splitError,
  ].filter(Boolean) as string[];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problems.length || saving) return;
    const data = {
      description: description.trim(),
      amount: Math.round(amountNum * 100) / 100,
      currency,
      category,
      paidBy,
      splitMethod: method,
      splits,
      groupId: group === NO_GROUP ? undefined : group,
      isRecurring,
      recurringFrequency: isRecurring ? frequency : undefined,
      date: new Date(`${date}T12:00:00`).toISOString(),
      notes: notes.trim() || undefined,
    };
    setSaving(true);
    const res = expense ? await updateExpense(expense.id, data) : await addExpense(data);
    setSaving(false);
    if (res.ok) onOpenChange(false);
  };

  const inputLabel = method === "exact" ? currency : method === "percentage" ? "%" : "shares";

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-xl">{expense ? "Edit expense" : "Add an expense"}</DialogTitle>
        <DialogDescription>Who paid, who shared it, and how to split it.</DialogDescription>
      </DialogHeader>

      <form onSubmit={submit} className="grid gap-5" noValidate>
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <div className="grid gap-2">
            <Label htmlFor="ex-desc">Description</Label>
            <Input id="ex-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Groceries, rent, dinner…" maxLength={120} autoFocus />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ex-amount">Amount</Label>
            <div className="flex gap-2">
              <Select value={currency} onValueChange={(v) => setCurrency(v as CurrencyCode)}>
                <SelectTrigger className="w-[76px] shrink-0" aria-label="Currency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {c.symbol} {c.code}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input id="ex-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="tabular-nums" />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="ex-cat">Category</Label>
            <Select value={category} onValueChange={(v) => setCategory(v as Category)}>
              <SelectTrigger id="ex-cat">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((c) => (
                  <SelectItem key={c.name} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ex-date">Date</Label>
            <Input id="ex-date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ex-group">Group</Label>
            <Select value={group} onValueChange={chooseGroup}>
              <SelectTrigger id="ex-group">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_GROUP}>No group</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Split between</legend>
          {candidates.length === 1 && (
            <p className="text-sm text-muted-foreground">Add friends or pick a group to split with someone.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {candidates.map((c) => {
              const on = selected.includes(c.id);
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => toggle(c.id)}
                  aria-pressed={on}
                  className={cn(
                    "inline-flex h-10 items-center gap-2 rounded-full pl-1 pr-3.5 text-sm font-medium transition-colors",
                    on ? "bg-tint text-tint-ink" : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  <PersonAvatar id={c.id === me.id ? me.id : c.id} name={c.id === me.id ? me.name : c.name} size="sm" className="size-8" />
                  {c.name}
                  {on && <Check className="size-4" aria-hidden />}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="ex-payer">Paid by</Label>
            <Select value={paidBy} onValueChange={setPaidBy}>
              <SelectTrigger id="ex-payer">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {candidates.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="ex-method">Split</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as SplitMethod)}>
              <SelectTrigger id="ex-method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {METHODS.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {participants.length > 0 && (
          <div className="rounded-[14px] bg-raised p-2">
            <table className="w-full text-sm">
              <caption className="sr-only">Each person&apos;s share</caption>
              <tbody>
                {participants.map((p) => {
                  const share = splits.find((s) => s.userId === p.id)?.amount;
                  return (
                    <tr key={p.id}>
                      <td className="px-2 py-1.5">{p.name}</td>
                      {method !== "equal" && (
                        <td className="w-[132px] px-1 py-1">
                          <div className="flex items-center gap-1.5">
                            <Input
                              aria-label={`${p.name}, ${inputLabel}`}
                              inputMode="decimal"
                              className="h-9 text-right tabular-nums"
                              value={inputs[p.id] ?? ""}
                              onChange={(e) => setInputs((prev) => ({ ...prev, [p.id]: Number(e.target.value) || 0 }))}
                            />
                            <span className="w-10 text-xs text-muted-foreground">{inputLabel}</span>
                          </div>
                        </td>
                      )}
                      <td className="w-[120px] px-2 py-1.5 text-right font-semibold tabular-nums">
                        {share !== undefined ? formatCurrency(share, currency) : "–"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {splitError && amountNum > 0 && <p className="px-2 pb-1 pt-2 text-sm text-warning">{splitError}</p>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="size-5 accent-[var(--expensi)]" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} />
            Repeats
            {isRecurring && (
              <select
                aria-label="How often"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as typeof frequency)}
                className="h-9 rounded-[10px] border border-input bg-card px-2 text-sm"
              >
                <option value="weekly">every week</option>
                <option value="monthly">every month</option>
                <option value="yearly">every year</option>
              </select>
            )}
          </label>
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="ex-notes">Notes</Label>
            <Textarea id="ex-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Optional" />
          </div>
        </div>

        {touched && problems.length > 0 && (
          <p role="alert" className="rounded-[10px] bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
            {problems[0]}
          </p>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving}>{saving ? "Saving…" : expense ? "Save changes" : "Add expense"}</Button>
        </div>
      </form>
    </>
  );
}
