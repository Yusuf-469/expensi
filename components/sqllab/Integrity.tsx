"use client";

import { useState } from "react";
import type { PGlite } from "@electric-sql/pglite";
import { Button } from "@/components/ui/button";

const CASES = [
  { id: "sum", title: "Splits that don't add up",
    why: "A ₹100 expense with only ₹60 assigned. A deferred constraint trigger checks the total at COMMIT.",
    sql: `BEGIN;
INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
VALUES ('Unbalanced dinner', 100, 'INR', 1, 1, 1, CURRENT_DATE);
INSERT INTO expense_splits (expense_id, user_id, amount)
VALUES (currval('expenses_id_seq'), 1, 60);
COMMIT;` },
  { id: "member", title: "Charging someone outside the group",
    why: "Meera is not in Chennai Flat 4B, so she cannot pay for its expenses.",
    sql: `INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
VALUES ('Ghost payer', 100, 'INR', 1, 8, 1, CURRENT_DATE);` },
  { id: "neg", title: "A negative amount",
    why: "A CHECK constraint demands amount > 0.",
    sql: `INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, expense_date)
VALUES ('Free money', -50, 'INR', 1, 1, 1, CURRENT_DATE);` },
  { id: "email", title: "The same email in a different case",
    why: "A unique index on lower(email) treats YUSUF@example.com and yusuf@example.com as one account.",
    sql: `INSERT INTO users (name, email) VALUES ('Impostor', 'YUSUF@EXAMPLE.COM');` },
  { id: "self", title: "Befriending yourself",
    why: "Friendships are stored once, with user_id < friend_id, so a pair can't repeat or point at itself.",
    sql: `INSERT INTO friendships (user_id, friend_id) VALUES (3, 3);` },
  { id: "rec", title: "A recurring expense with no frequency",
    why: "is_recurring = true requires a recurring_frequency.",
    sql: `INSERT INTO expenses (description, amount, currency, category_id, paid_by, group_id, is_recurring, expense_date)
VALUES ('Mystery subscription', 99, 'INR', 1, 1, 1, TRUE, CURRENT_DATE);` },
];

type Out = { ok: boolean; msg: string };

export function Integrity({ db }: { db: PGlite }) {
  const [out, setOut] = useState<Record<string, Out>>({});
  const attempt = async (id: string, sql: string) => {
    try {
      await db.exec(sql);
      setOut((o) => ({ ...o, [id]: { ok: true, msg: "Accepted. The database should have refused this." } }));
    } catch (e) {
      try { await db.exec("ROLLBACK"); } catch { /* nothing open */ }
      setOut((o) => ({ ...o, [id]: { ok: false, msg: (e as Error).message } }));
    }
  };
  return (
    <div>
      <p className="max-w-prose text-sm text-muted-foreground">
        Good data starts in the database, not the form. Each card tries to write something wrong. Run it and read what PostgreSQL says.
      </p>
      <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 md:grid-cols-2">
        {CASES.map((c) => (
          <li key={c.id} className="min-w-0">
            <h3 className="font-semibold">{c.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{c.why}</p>
            <pre className="mt-3 overflow-x-auto rounded-md bg-slate-950 p-3 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs leading-relaxed text-slate-200">{c.sql}</pre>
            <Button size="sm" variant="outline" className="mt-3 h-11 w-full sm:h-9 sm:w-auto" onClick={() => attempt(c.id, c.sql)}>Try to write it</Button>
            {out[c.id] && (
              <p role="status" className={`mt-3 rounded-md border p-3 text-sm ${out[c.id].ok ? "border-amber-500/50 bg-amber-500/10" : "border-[var(--expensi)]/40 bg-[var(--expensi)]/10"}`}>
                <span className="font-medium">{out[c.id].ok ? "Accepted: " : "Rejected: "}</span>{out[c.id].msg}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
