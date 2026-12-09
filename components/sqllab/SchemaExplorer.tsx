"use client";

import { useEffect, useState } from "react";
import type { PGlite } from "@electric-sql/pglite";
import { cell, runSql, type RunResult } from "@/lib/sqlLab/db";
import { ResultTable } from "./QueryLab";

interface Col { table_name: string; column_name: string; data_type: string; is_nullable: string; column_default: string | null }
interface Con { table_name: string; def: string }

export function SchemaExplorer({ db, version }: { db: PGlite; version: number }) {
  const [cols, setCols] = useState<Col[]>([]);
  const [cons, setCons] = useState<Con[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [sel, setSel] = useState("expenses");
  const [sample, setSample] = useState<RunResult | null>(null);

  useEffect(() => {
    (async () => {
      const c = await db.query<Col>(
        `SELECT table_name, column_name, data_type, is_nullable, column_default
         FROM information_schema.columns WHERE table_schema='expensi'
           AND table_name IN (SELECT tablename FROM pg_tables WHERE schemaname='expensi')
         ORDER BY table_name, ordinal_position`);
      setCols(c.rows);
      const k = await db.query<Con>(
        `SELECT conrelid::regclass::text AS table_name, pg_get_constraintdef(oid) AS def
         FROM pg_constraint WHERE connamespace = 'expensi'::regnamespace ORDER BY 1, contype`);
      setCons(k.rows.map((r) => ({ ...r, table_name: r.table_name.replace("expensi.", "") })));
      const names = [...new Set(c.rows.map((r) => r.table_name))];
      const out: Record<string, number> = {};
      for (const n of names) out[n] = Number((await db.query<{ n: string }>(`SELECT COUNT(*) AS n FROM ${n}`)).rows[0].n);
      setCounts(out);
    })();
  }, [db, version]);

  useEffect(() => { runSql(db, `SELECT * FROM ${sel} LIMIT 8`).then(setSample).catch(() => setSample(null)); }, [db, sel, version]);

  const tables = Object.keys(counts);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <nav aria-label="Tables" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:overflow-visible lg:px-0"><ul className="flex gap-1.5 lg:block lg:space-y-0.5">
        {tables.map((t) => (
          <li key={t}>
            <button onClick={() => setSel(t)} aria-current={t === sel}
              className={`flex min-h-10 shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-md border border-border px-3 py-2 text-sm lg:w-full lg:border-0 focus-visible:outline-2 focus-visible:outline-[var(--expensi)] ${
                t === sel ? "bg-[var(--expensi)]/10 font-medium text-[var(--expensi-dark)] dark:text-[var(--expensi-light)]" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
              <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace]">{t}</span>
              <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs tabular-nums">{counts[t]}</span>
            </button>
          </li>
        ))}
      </ul></nav>
      <div className="min-w-0 space-y-6">
        <section>
          <h2 className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-lg font-semibold">{sel}</h2>
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[26rem] text-sm">
            <thead><tr className="text-left text-muted-foreground"><th className="py-1 font-medium">Column</th><th className="font-medium">Type</th><th className="font-medium">Null?</th><th className="font-medium">Default</th></tr></thead>
            <tbody>
              {cols.filter((c) => c.table_name === sel).map((c) => (
                <tr key={c.column_name} className="border-t border-border">
                  <td className="py-1.5 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace]">{c.column_name}</td>
                  <td>{c.data_type}</td>
                  <td>{c.is_nullable === "YES" ? "yes" : "no"}</td>
                  <td className="max-w-[14rem] truncate font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs text-muted-foreground">{cell(c.column_default)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
        <section>
          <h3 className="text-sm font-semibold">Rules the database enforces</h3>
          <ul className="mt-2 space-y-1.5">
            {cons.filter((c) => c.table_name === sel).map((c, i) => (
              <li key={i} className="break-words rounded bg-muted px-3 py-1.5 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs">{c.def}</li>
            ))}
          </ul>
        </section>
        <section>
          <h3 className="text-sm font-semibold">First 8 rows</h3>
          <div className="mt-2 overflow-hidden rounded-md ring-1 ring-border">{sample && <ResultTable r={sample} />}</div>
        </section>
      </div>
    </div>
  );
}
