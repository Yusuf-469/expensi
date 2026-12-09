import path from "node:path";
import { SCHEMA } from "./schema";

/**
 * One tiny interface over two engines:
 *  - DATABASE_URL set: a real PostgreSQL server through node-postgres (production, any host).
 *  - not set: PGlite, PostgreSQL compiled to WebAssembly, persisted in .data/pg (local development).
 * Both speak the same SQL, so every query below runs unchanged on either.
 */
export type Row = Record<string, unknown>;
export interface Q {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}
interface Engine extends Q {
  tx<T>(fn: (q: Q) => Promise<T>): Promise<T>;
}

async function connectPg(url: string): Promise<Engine> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    // Hosted Postgres (Neon, Supabase, RDS) needs TLS; set DATABASE_SSL=false for a local server.
    ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: process.env.DATABASE_SSL_STRICT !== "false" },
  });
  const run = async <T,>(c: { query: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }> }, sql: string, params?: unknown[]) =>
    (await c.query(sql, params)).rows as T[];
  return {
    query: (sql, params) => run(pool, sql, params),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const out = await fn({ query: (sql, params) => run(client, sql, params) });
        await client.query("COMMIT");
        return out;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function connectPglite(): Promise<Engine> {
  if (process.env.NODE_ENV === "production" && !process.env.ALLOW_EMBEDDED_DB) {
    throw new Error("DATABASE_URL is not set. Point it at a PostgreSQL database (or set ALLOW_EMBEDDED_DB=1 for a single-server setup).");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.join(process.env.EXPENSI_DATA_DIR || path.join(process.cwd(), ".data"), "pg");
  const db = await PGlite.create(dir);
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows as never[],
    tx: (fn) => db.transaction((t) => fn({ query: async (sql, params) => (await t.query(sql, params)).rows as never[] })),
  };
}

// One engine per server process; the global survives Next's hot reloads in development.
const g = globalThis as unknown as { __expensiDb?: Promise<Engine> };

function engine(): Promise<Engine> {
  if (!g.__expensiDb) {
    g.__expensiDb = (async () => {
      const e = process.env.DATABASE_URL ? await connectPg(process.env.DATABASE_URL) : await connectPglite();
      await e.tx(async (q) => {
        // Serialise first-run setup across instances; a no-op on PGlite.
        await q.query("SELECT pg_advisory_xact_lock(5182907)");
        for (const stmt of SCHEMA.split(";").map((s) => s.trim()).filter(Boolean)) await q.query(stmt);
      });
      return e;
    })().catch((err) => {
      g.__expensiDb = undefined;
      throw err;
    });
  }
  return g.__expensiDb;
}

export const db: Engine = {
  query: async (sql, params) => (await engine()).query(sql, params),
  tx: async (fn) => (await engine()).tx(fn),
};
