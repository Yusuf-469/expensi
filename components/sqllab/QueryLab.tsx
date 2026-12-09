"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PGlite } from "@electric-sql/pglite";
import { Button } from "@/components/ui/button";
import { cell, runSql, type RunResult } from "@/lib/sqlLab/db";

interface Q { id: string; title: string; sql: string }

export function ResultTable({ r }: { r: RunResult }) {
  if (r.fields.length === 0)
    return <p className="p-4 text-sm text-muted-foreground">Statement ran. It returned no rows.</p>;
  const isNum = (i: number) => r.rows.length > 0 && r.rows.every((row) => row[i] === null || /^-?\d+(\.\d+)?$/.test(String(row[i])));
  return (
    <div className="max-h-[26rem] overflow-auto overscroll-x-contain">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-muted">
          <tr>
            {r.fields.map((f, i) => (
              <th key={f} scope="col" className={`whitespace-nowrap px-3 py-2 font-medium ${isNum(i) ? "text-right" : "text-left"}`}>{f}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {r.rows.map((row, ri) => (
            <tr key={ri} className="border-t border-border hover:bg-muted/50">
              {row.map((v, ci) => (
                <td key={ci} className={`whitespace-nowrap px-3 py-1.5 ${isNum(ci) ? "text-right font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] tabular-nums" : ""}`}>{cell(v)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function QueryLab({ db }: { db: PGlite }) {
  const [queries, setQueries] = useState<Q[]>([]);
  const [active, setActive] = useState("Q1");
  const [sql, setSql] = useState("");
  const [res, setRes] = useState<RunResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  const run = useCallback(async (text: string) => {
    setRunning(true); setErr(null);
    try { setRes(await runSql(db, text)); }
    catch (e) { setRes(null); setErr((e as Error).message); }
    finally { setRunning(false); }
  }, [db]);

  useEffect(() => {
    fetch("/sql/queries.json").then((r) => r.json()).then((qs: Q[]) => {
      setQueries(qs); setSql(qs[0].sql); run(qs[0].sql);
    });
  }, [run]);

  const pick = (q: Q) => { setActive(q.id); setSql(q.sql); run(q.sql); };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="lg:hidden">
        <label htmlFor="qpick" className="mb-1.5 block text-sm font-medium">Example query</label>
        <select id="qpick" value={active} onChange={(e) => { const q = queries.find((x) => x.id === e.target.value); if (q) pick(q); }}
          className="h-11 w-full rounded-md border border-input bg-transparent px-3 text-base focus-visible:outline-2 focus-visible:outline-[var(--expensi)]">
          {queries.map((q) => <option key={q.id} value={q.id}>{q.id} · {q.title}</option>)}
        </select>
      </div>
      <nav aria-label="Example queries" className="hidden lg:block lg:max-h-[40rem] lg:overflow-y-auto">
        <ul className="space-y-0.5">
          {queries.map((q) => (
            <li key={q.id}>
              <button onClick={() => pick(q)} aria-current={q.id === active}
                className={`w-full rounded-md px-3 py-2 text-left text-sm leading-snug transition-colors focus-visible:outline-2 focus-visible:outline-[var(--expensi)] ${
                  q.id === active ? "bg-[var(--expensi)]/10 font-medium text-[var(--expensi-dark)] dark:text-[var(--expensi-light)]" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}>
                <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs">{q.id}</span> {q.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-w-0">
        <label htmlFor="editor" className="sr-only">SQL editor</label>
        <textarea id="editor" ref={area} value={sql} spellCheck={false} onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); run(sql); } }}
          className="h-52 w-full resize-y rounded-md bg-slate-950 p-3 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-base leading-relaxed text-slate-100 sm:h-64 sm:p-4 sm:text-[13px] focus-visible:outline-2 focus-visible:outline-[var(--expensi)]" />
        <div className="mt-3 grid grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap">
          <Button onClick={() => run(sql)} disabled={running} className="h-11 bg-[var(--expensi)] text-white hover:bg-[var(--expensi-dark)] sm:h-9">
            {running ? "Running" : "Run query"}
          </Button>
          <Button variant="outline" className="h-11 sm:h-9" onClick={() => run(`EXPLAIN (ANALYZE, BUFFERS) ${sql.trim().replace(/;\s*$/, "")}`)}>Explain plan</Button>
          <span className="col-span-2 order-last text-xs text-muted-foreground sm:order-none sm:col-span-1">Edit anything, it is your own database. <span className="hidden sm:inline">Ctrl or ⌘ + Enter runs it.</span></span>
          {res && <span className="col-span-2 text-right sm:col-span-1 sm:ml-auto font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs tabular-nums text-muted-foreground">{res.rows.length} rows in {res.ms.toFixed(1)} ms</span>}
        </div>
        <div className="mt-4 overflow-hidden rounded-md ring-1 ring-border">
          {err ? <p role="alert" className="bg-[#E2704A]/10 p-4 font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-sm">{err}</p>
            : res ? <ResultTable r={res} /> : <p className="p-4 text-sm text-muted-foreground">Running…</p>}
        </div>
      </div>
    </div>
  );
}
