"use client";

import { useEffect, useState } from "react";
import { Database, RotateCcw } from "lucide-react";
import { AppLayout } from "@/components/expensi/AppLayout";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDb } from "@/components/sqllab/useDb";
import { Ledger } from "@/components/sqllab/Ledger";
import { QueryLab } from "@/components/sqllab/QueryLab";
import { SchemaExplorer } from "@/components/sqllab/SchemaExplorer";
import { Integrity } from "@/components/sqllab/Integrity";

export default function SqlLabPage() {
  const { db, error, stage, version, bump, reset } = useDb();
  const [pg, setPg] = useState("");

  useEffect(() => {
    if (!db) return;
    db.query<{ v: string }>("SELECT split_part(version(), ' ', 2) AS v").then((r) => setPg(r.rows[0].v));
  }, [db]);

  return (
    <AppLayout>
      <div className="mx-auto max-w-6xl p-4 pb-16 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
              <Database className="h-6 w-6 text-[var(--expensi)]" aria-hidden /> SQL Lab
            </h1>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Expensi's data model as a real PostgreSQL database. It runs entirely in this tab: add an expense, settle a debt or write your own query, and the database answers.
            </p>
          </div>
          <div className="flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-start">
            {pg && <span className="font-[ui-monospace,SFMono-Regular,Menlo,Consolas,monospace] text-xs text-muted-foreground">PostgreSQL {pg}</span>}
            <Button variant="outline" size="sm" className="min-h-10 sm:min-h-0" onClick={reset} disabled={!db && !error}>
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden /> Reset data
            </Button>
          </div>
        </header>

        {error ? (
          <p role="alert" className="mt-10 rounded-md border border-[#E2704A]/50 bg-[#E2704A]/10 p-4 text-sm">
            The in-browser database failed to start: {error}. Reload the page. If it keeps failing, your browser may block WebAssembly.
          </p>
        ) : !db ? (
          <div className="mt-10" role="status">
            <p className="text-sm text-muted-foreground">{stage}…</p>
            <Skeleton className="mt-4 h-64 w-full" />
          </div>
        ) : (
          <Tabs defaultValue="ledger" className="mt-8">
            <TabsList className="grid h-auto w-full grid-cols-4 sm:inline-flex sm:w-auto">
              <TabsTrigger value="ledger" className="min-h-10 px-2 text-xs sm:px-3 sm:text-sm">Ledger</TabsTrigger>
              <TabsTrigger value="query" className="min-h-10 px-2 text-xs sm:px-3 sm:text-sm">Query lab</TabsTrigger>
              <TabsTrigger value="schema" className="min-h-10 px-2 text-xs sm:px-3 sm:text-sm">Schema</TabsTrigger>
              <TabsTrigger value="integrity" className="min-h-10 px-2 text-xs sm:px-3 sm:text-sm">Break it</TabsTrigger>
            </TabsList>
            <TabsContent value="ledger" className="mt-8"><Ledger db={db} version={version} bump={bump} /></TabsContent>
            <TabsContent value="query" className="mt-8"><QueryLab db={db} /></TabsContent>
            <TabsContent value="schema" className="mt-8"><SchemaExplorer db={db} version={version} /></TabsContent>
            <TabsContent value="integrity" className="mt-8"><Integrity db={db} /></TabsContent>
          </Tabs>
        )}
      </div>
    </AppLayout>
  );
}
