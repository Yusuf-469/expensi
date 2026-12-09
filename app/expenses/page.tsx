"use client";

import { useMemo, useState } from "react";
import { Download, Plus, Search, X } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CategoryChip, EmptyNote, Money, PageHeader, PersonAvatar } from "@/components/expensi/Bits";
import { AddExpenseModal } from "@/components/expensi/modals/AddExpenseModal";
import { ExpenseDetailDialog } from "@/components/expensi/modals/ExpenseDetailDialog";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { CATEGORIES, type Category, type Expense } from "@/types";
import { formatDate, formatMoneyShort } from "@/lib/utils";

export default function ExpensesPage() {
  return (
    <AppLayout>
      <ExpensesScreen />
    </AppLayout>
  );
}

type Sort = "newest" | "oldest" | "largest" | "smallest";

function csvCell(v: string | number) {
  const s = String(v);
  // Quote everything and neutralise spreadsheet formulas.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
}

function ExpensesScreen() {
  const { user } = useAuth();
  const { expenses, friends, groups, getUserName } = useExpenses();
  const me = user!;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<Category | "all">("all");
  const [person, setPerson] = useState("all");
  const [group, setGroup] = useState("all");
  const [sort, setSort] = useState<Sort>("newest");
  const [addOpen, setAddOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = expenses.filter(
      (e) =>
        (!q || e.description.toLowerCase().includes(q) || e.notes?.toLowerCase().includes(q)) &&
        (category === "all" || e.category === category) &&
        (person === "all" || e.paidBy === person || e.splits.some((s) => s.userId === person)) &&
        (group === "all" || (group === "none" ? !e.groupId : e.groupId === group)),
    );
    const cmp: Record<Sort, (a: Expense, b: Expense) => number> = {
      newest: (a, b) => b.date.localeCompare(a.date),
      oldest: (a, b) => a.date.localeCompare(b.date),
      largest: (a, b) => b.amount - a.amount,
      smallest: (a, b) => a.amount - b.amount,
    };
    return list.sort(cmp[sort]);
  }, [expenses, query, category, person, group, sort]);

  const myShare = (e: Expense) => e.splits.find((s) => s.userId === me.id)?.amount ?? 0;
  const lent = (e: Expense) => (e.paidBy === me.id ? e.amount - myShare(e) : -myShare(e));
  const totalShare = rows.reduce((s, e) => s + myShare(e), 0);
  const filtered = query || category !== "all" || person !== "all" || group !== "all";
  const groupName = (id?: string) => groups.find((g) => g.id === id)?.name;

  const clear = () => {
    setQuery("");
    setCategory("all");
    setPerson("all");
    setGroup("all");
  };

  const exportCsv = () => {
    const header = ["Date", "Description", "Category", "Group", "Paid by", "Amount", "Currency", "Your share"];
    const lines = rows.map((e) =>
      [e.date.slice(0, 10), e.description, e.category, groupName(e.groupId) ?? "", getUserName(e.paidBy), e.amount.toFixed(2), e.currency, myShare(e).toFixed(2)]
        .map(csvCell)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `expensi-expenses-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title="Expenses"
        finding={
          expenses.length === 0
            ? "Every shared bill you add lands here."
            : `${rows.length} ${rows.length === 1 ? "expense" : "expenses"}${filtered ? " match" : ""}. Your share of them is ${formatMoneyShort(totalShare, me.defaultCurrency)}.`
        }
      >
        <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="size-4" aria-hidden /> Export CSV
        </Button>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="size-4" aria-hidden /> Add an expense
        </Button>
      </PageHeader>

      <div className="mb-4 grid gap-2 rounded-[20px] bg-card p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_170px_170px_150px_auto]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Search expenses" placeholder="Search descriptions and notes" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-10" />
        </div>
        <Select value={category} onValueChange={(v) => setCategory(v as Category | "all")}>
          <SelectTrigger aria-label="Category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.name} value={c.name}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={person} onValueChange={setPerson}>
          <SelectTrigger aria-label="Person">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Everyone</SelectItem>
            {friends.map((f) => (
              <SelectItem key={f.friendId} value={f.friendId}>
                {f.friend.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={group} onValueChange={setGroup}>
          <SelectTrigger aria-label="Group">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All groups</SelectItem>
            <SelectItem value="none">Not in a group</SelectItem>
            {groups.map((g) => (
              <SelectItem key={g.id} value={g.id}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as Sort)}>
          <SelectTrigger aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="largest">Largest first</SelectItem>
            <SelectItem value="smallest">Smallest first</SelectItem>
          </SelectContent>
        </Select>
        {filtered && (
          <Button variant="ghost" onClick={clear} className="justify-self-start">
            <X className="size-4" aria-hidden /> Clear
          </Button>
        )}
      </div>

      <section className="rounded-[20px] bg-card p-2 sm:p-3" aria-label="Expense list">
        {rows.length === 0 ? (
          <div className="p-3">
            {expenses.length === 0 ? (
              <EmptyNote title="No expenses yet" action={<Button onClick={() => setAddOpen(true)}>Add your first expense</Button>}>
                Add a bill you shared and Expensi splits it and keeps the balances.
              </EmptyNote>
            ) : (
              <EmptyNote title="Nothing matches these filters" action={<Button variant="outline" onClick={clear}>Clear filters</Button>} />
            )}
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">Date</th>
                <th scope="col" className="px-3 py-2.5 font-medium">Expense</th>
                <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">Category</th>
                <th scope="col" className="hidden px-3 py-2.5 text-right font-medium sm:table-cell">Amount</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium">For you</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const l = lent(e);
                return (
                  <tr key={e.id} className="cursor-pointer rounded-[12px] hover:bg-raised" onClick={() => setOpenId(e.id)}>
                    <td className="hidden whitespace-nowrap rounded-l-[12px] px-3 py-3 text-muted-foreground tabular-nums md:table-cell">{formatDate(e.date)}</td>
                    <td className="w-full max-w-0 rounded-l-[12px] px-3 py-3 md:rounded-none">
                      <button
                        className="flex w-full min-w-0 items-center gap-3 text-left"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setOpenId(e.id);
                        }}
                      >
                        <PersonAvatar id={e.paidBy} name={getUserName(e.paidBy) === "You" ? me.name : getUserName(e.paidBy)} size="sm" className="size-8" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{e.description}</span>
                          <span className="block truncate text-muted-foreground">
                            {getUserName(e.paidBy)} paid{groupName(e.groupId) ? ` · ${groupName(e.groupId)}` : ""}
                            <span className="md:hidden"> · {formatDate(e.date)}</span>
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="hidden px-3 py-3 lg:table-cell">
                      <CategoryChip category={e.category} />
                    </td>
                    <td className="hidden px-3 py-3 text-right font-medium tabular-nums sm:table-cell">{formatMoneyShort(e.amount, e.currency)}</td>
                    <td className="whitespace-nowrap rounded-r-[12px] px-3 py-3 text-right">
                      <Money amount={l} currency={e.currency} signed className="font-semibold" />
                      <span className="block text-xs text-muted-foreground">{Math.abs(l) < 0.01 ? "not involved" : l > 0 ? "you lent" : "you borrowed"}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AddExpenseModal open={addOpen} onOpenChange={setAddOpen} />
      <ExpenseDetailDialog expenseId={openId} onClose={() => setOpenId(null)} />
    </>
  );
}
