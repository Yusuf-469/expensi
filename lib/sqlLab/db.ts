import type { PGlite } from "@electric-sql/pglite";

/**
 * A real PostgreSQL running in the browser (PGlite = Postgres compiled to WASM).
 * It loads the exact same sql/*.sql files that ship in this repo.
 */
const FILES = ["01_schema.sql", "02_seed.sql", "04_functions.sql"] as const;

let dbPromise: Promise<PGlite> | null = null;

async function init(onStage?: (s: string) => void): Promise<PGlite> {
  onStage?.("Starting PostgreSQL in your browser");
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.waitReady;
  for (const f of FILES) {
    onStage?.(`Running ${f}`);
    const res = await fetch(`/sql/${f}`);
    if (!res.ok) throw new Error(`Could not load /sql/${f} (${res.status})`);
    await db.exec(await res.text());
  }
  await db.exec("SET search_path = expensi, public");
  return db;
}

export function getDb(onStage?: (s: string) => void): Promise<PGlite> {
  if (!dbPromise) {
    dbPromise = init(onStage).catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

export async function resetDb(onStage?: (s: string) => void): Promise<PGlite> {
  const old = dbPromise;
  dbPromise = null;
  if (old) {
    try {
      await (await old).close();
    } catch {
      /* ignore */
    }
  }
  return getDb(onStage);
}

export interface RunResult {
  fields: string[];
  rows: unknown[][];
  ms: number;
}

/** Run one or more statements; returns the last result set. Rolls back on error. */
export async function runSql(db: PGlite, sql: string): Promise<RunResult> {
  const t0 = performance.now();
  try {
    const results = await db.exec(sql, { rowMode: "array" });
    const last = [...results].reverse().find((r) => r.fields.length > 0) ?? results[results.length - 1];
    return {
      fields: last ? last.fields.map((f) => f.name) : [],
      rows: (last?.rows as unknown[][]) ?? [],
      ms: performance.now() - t0,
    };
  } catch (e) {
    try {
      await db.exec("ROLLBACK");
    } catch {
      /* no open transaction */
    }
    throw e;
  }
}

export const inr = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);

export const cell = (v: unknown): string => {
  if (v === null || v === undefined) return "–";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};
