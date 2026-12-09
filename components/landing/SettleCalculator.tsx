"use client";

import { useState } from "react";
import { simplifyDebts } from "@/lib/debtSimplification";
import { formatMoneyShort } from "@/lib/utils";
import { PersonAvatar } from "@/components/expensi/Bits";

const START = [
  { id: "aanya", name: "Aanya", paid: 27600 },
  { id: "kabir", name: "Kabir", paid: 31450 },
  { id: "meera", name: "Meera", paid: 6340 },
  { id: "dev", name: "Dev", paid: 4200 },
  { id: "rohan", name: "Rohan", paid: 0 },
];

/**
 * The landing page's live piece: change what each friend paid on a trip and watch the
 * tangle of IOUs collapse to the fewest transfers, using the same algorithm as the app.
 */
export function SettleCalculator() {
  const [people, setPeople] = useState(START);
  const total = people.reduce((s, p) => s + p.paid, 0);
  const share = total / people.length;
  const plan = simplifyDebts(people.map((p) => ({ userId: p.id, name: p.name, balance: p.paid - share })));
  // With an equal split, two people owe each other something whenever they paid different amounts.
  let raw = 0;
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) if (Math.abs(people[i].paid - people[j].paid) >= 1) raw++;

  return (
    <div className="rounded-[24px] bg-card p-5 sm:p-7" data-ui>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">Goa trip, five friends</h2>
        <button
          type="button"
          onClick={() => setPeople(START)}
          className="h-9 shrink-0 rounded-full px-3 text-sm font-semibold text-expensi hover:bg-tint"
        >
          Reset
        </button>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Change what anyone paid. Everyone shares equally.</p>

      <ul className="mt-5 grid grid-cols-1 gap-2">
        {people.map((p, i) => (
          <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_6.5rem_5.25rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_8.5rem_6rem] sm:gap-3">
            <label htmlFor={`paid-${p.id}`} className="flex min-w-0 items-center gap-2.5 text-sm font-medium">
              <PersonAvatar id={`landing-${p.id}`} name={p.name} size="sm" className="hidden size-8 sm:inline-grid" />
              <span className="truncate">
                {p.name}
                <span className="hidden sm:inline"> paid</span>
              </span>
            </label>
            <input
              id={`paid-${p.id}`}
              inputMode="numeric"
              value={p.paid === 0 ? "" : String(p.paid)}
              placeholder="0"
              onChange={(e) => {
                const v = Math.min(10_000_000, Math.max(0, Number(e.target.value.replace(/[^\d]/g, "")) || 0));
                setPeople((prev) => prev.map((x, j) => (j === i ? { ...x, paid: v } : x)));
              }}
              className="h-11 w-full rounded-[10px] border border-input bg-card px-3 text-right text-base tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
            />
            <span className={`text-right text-sm font-semibold tabular-nums ${p.paid - share > 0.5 ? "text-positive" : ""}`}>
              {Math.abs(p.paid - share) < 0.5 ? "square" : `${p.paid - share > 0 ? "+" : "−"}${formatMoneyShort(Math.abs(Math.round(p.paid - share)), "INR")}`}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-6 rounded-[16px] bg-tint p-5 text-tint-ink" aria-live="polite">
        <p className="flex items-end gap-3">
          <span className="text-[56px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{plan.length}</span>
          <span className="pb-1.5 text-sm">
            {plan.length === 1 ? "payment settles" : "payments settle"} everyone, instead of {raw} separate {raw === 1 ? "debt" : "debts"}.
          </span>
        </p>
        {plan.length > 0 && (
          <ol className="mt-4 grid grid-cols-1 gap-1.5 text-sm">
            {plan.map((t) => (
              <li key={`${t.from}-${t.to}`} className="flex items-center justify-between gap-3 rounded-[10px] bg-card px-3.5 py-2.5 text-foreground">
                <span>
                  <span className="font-semibold">{t.fromName}</span> pays <span className="font-semibold">{t.toName}</span>
                </span>
                <span className="font-semibold tabular-nums">{formatMoneyShort(Math.round(t.amount), "INR")}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-sm">
          Total {formatMoneyShort(total, "INR")} · each share {formatMoneyShort(Math.round(share), "INR")}
        </p>
      </div>
    </div>
  );
}
