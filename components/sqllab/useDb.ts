"use client";
import { useEffect, useState, useCallback } from "react";
import type { PGlite } from "@electric-sql/pglite";
import { getDb, resetDb } from "@/lib/sqlLab/db";

export function useDb() {
  const [db, setDb] = useState<PGlite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState("Starting PostgreSQL in your browser");
  const [version, setVersion] = useState(0); // bumps when data changes

  useEffect(() => {
    let alive = true;
    getDb(setStage)
      .then((d) => alive && setDb(d))
      .catch((e) => alive && setError(e?.message ?? String(e)));
    return () => {
      alive = false;
    };
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const reset = useCallback(async () => {
    setDb(null);
    setError(null);
    try {
      setDb(await resetDb(setStage));
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  return { db, error, stage, version, bump, reset };
}
