"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useExpenses } from "@/contexts/ExpenseContext";
import { formatCurrency, formatDate } from "@/lib/utils";
import { CategoryChip, PersonAvatar } from "../Bits";
import { AddExpenseModal } from "./AddExpenseModal";

const METHOD_LABEL = { equal: "split equally", exact: "split by exact amounts", percentage: "split by percentage", shares: "split by shares" };

export function ExpenseDetailDialog({ expenseId, onClose }: { expenseId: string | null; onClose: () => void }) {
  const { user } = useAuth();
  const { expenses, groups, deleteExpense, getUserName } = useExpenses();
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const e = expenses.find((x) => x.id === expenseId);
  const group = groups.find((g) => g.id === e?.groupId);

  const close = () => {
    setConfirming(false);
    onClose();
  };

  return (
    <>
      <Dialog open={!!e && !editing} onOpenChange={(o) => !o && close()}>
        <DialogContent className="sm:max-w-[520px]">
          {e && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <CategoryChip category={e.category} />
                  {e.isRecurring && <span className="text-xs font-semibold text-muted-foreground">Repeats {e.recurringFrequency}</span>}
                </div>
                <DialogTitle className="pt-2 text-xl">{e.description}</DialogTitle>
                <DialogDescription>
                  {formatDate(e.date)}
                  {group ? ` · ${group.name}` : ""}
                </DialogDescription>
              </DialogHeader>

              <div>
                <p className="text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{formatCurrency(e.amount, e.currency)}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Paid by {getUserName(e.paidBy)}, {METHOD_LABEL[e.splitMethod]}.
                </p>
              </div>

              <ul className="grid gap-1 rounded-[14px] bg-raised p-2">
                {e.splits.map((s) => (
                  <li key={s.userId} className="flex min-h-11 items-center gap-3 px-2">
                    <PersonAvatar id={s.userId} name={s.userId === user?.id ? user.name : getUserName(s.userId)} size="sm" className="size-8" />
                    <span className="flex-1">
                      {getUserName(s.userId)}
                      {s.percentage !== undefined && <span className="text-muted-foreground"> · {s.percentage}%</span>}
                      {s.shares !== undefined && e.splitMethod === "shares" && <span className="text-muted-foreground"> · {s.shares} {s.shares === 1 ? "share" : "shares"}</span>}
                    </span>
                    <span className="font-semibold tabular-nums">{formatCurrency(s.amount, e.currency)}</span>
                  </li>
                ))}
              </ul>

              {e.notes && <p className="rounded-[14px] bg-raised p-4 text-sm">{e.notes}</p>}

              {confirming ? (
                <div className="rounded-[14px] bg-destructive/10 p-4" role="alert">
                  <p className="font-semibold text-destructive">Delete this expense?</p>
                  <p className="mt-1 text-sm">Balances will be recalculated without it. This cannot be undone.</p>
                  <div className="mt-3 flex gap-2">
                    <Button
                      variant="destructive"
                      onClick={() => {
                        deleteExpense(e.id);
                        close();
                      }}
                    >
                      Delete expense
                    </Button>
                    <Button variant="outline" onClick={() => setConfirming(false)}>
                      Keep it
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button variant="outline" onClick={() => setConfirming(true)}>
                    <Trash2 className="size-4" aria-hidden /> Delete
                  </Button>
                  <Button onClick={() => setEditing(true)}>
                    <Pencil className="size-4" aria-hidden /> Edit
                  </Button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
      {e && (
        <AddExpenseModal
          open={editing}
          onOpenChange={(o) => {
            setEditing(o);
            if (!o) close();
          }}
          expense={e}
        />
      )}
    </>
  );
}
