import { MIN_MEAN_CALLS, NPLUS1_LIST } from "./constants.ts";
import { type Interval, pgStatements, type Repeat, repeats } from "./logs.ts";
import { mergeSnapshots, type Snapshot, type Statement, top } from "./pg.ts";
import type { RunDir } from "./procedures/run-dir.ts";

export interface ExplainItem {
  query: string;
  plan: string;
  usesSeqScan: boolean;
  executionMs: number | null;
  candidate: {
    index: string;
    after: string;
    afterNoSeqScan: string;
    costBefore: number;
    costAfter: number;
  } | null;
  note: string;
}
export interface Grouped {
  sql: string;
  max: number;
  windows: number;
  procedures: Set<string>;
}

/** Statistics segments of the run; segment 00 is the state before the run (the first reset). */
export function loadStatistics(run: RunDir): {
  statements: Statement[];
  byTotal: Statement[];
  byMean: Statement[];
  tables: {
    idx_scan: number;
    relname: string;
    seq_scan: number;
    seq_tup_read: number;
    n_live_tup: number;
  }[];
} {
  const snaps = run
    .files("segments", /^stats-(?!00)\d+\.json$/)
    .map((f) => JSON.parse(run.read(`segments/${f}`)) as Snapshot);
  const merged = mergeSnapshots(snaps);
  const tables = merged.tables
    .map((t) => ({ ...t, idx_scan: t.idx_scan ?? 0 }))
    .toSorted((a, b) => b.seq_scan - a.seq_scan);
  const frequent = (s: Statement): boolean => s.calls >= MIN_MEAN_CALLS;
  return {
    statements: merged.statements,
    byTotal: top(merged.statements, "total_exec_time"),
    byMean: top(merged.statements.filter(frequent), "mean_exec_time"),
    tables,
  };
}

function recordRepeat(grouped: Map<string, Grouped>, repeat: Repeat): void {
  const have = grouped.get(repeat.sql) ?? {
    sql: repeat.sql,
    max: 0,
    windows: 0,
    procedures: new Set<string>(),
  };
  have.max = Math.max(have.max, repeat.count);
  have.windows += 1;
  for (const procedure of repeat.procedures) have.procedures.add(procedure);
  grouped.set(repeat.sql, have);
}

/** N+1 candidates: only SELECTs that ran inside a tRPC window (seed and fixture inserts are not screen behaviour). */
export function nPlusOne(run: RunDir, windows: readonly Interval[]): Grouped[] {
  const log = run.exists("logs/postgres-wr-run.log") ? run.read("logs/postgres-wr-run.log") : "";
  const grouped = new Map<string, Grouped>();
  for (const repeat of repeats(pgStatements(log), windows)) {
    if (/^\s*select/i.test(repeat.sql) && repeat.procedures.length > 0) {
      recordRepeat(grouped, repeat);
    }
  }
  return [...grouped.values()].toSorted((a, b) => b.windows - a.windows).slice(0, NPLUS1_LIST);
}

const richer = (have: ExplainItem | undefined, e: ExplainItem): boolean =>
  !have || (have.plan === "" && e.plan !== "") || (!have.candidate && e.candidate !== null);

/** One explain file per segment; keeps the richest result per statement text. */
export function loadExplain(run: RunDir): ExplainItem[] {
  const byQuery = new Map<string, ExplainItem>();
  const segments = run
    .files("segments", /^explain-(?!00)\d+\.json$/)
    .flatMap((file) => JSON.parse(run.read(`segments/${file}`)) as ExplainItem[]);
  for (const entry of segments) {
    if (richer(byQuery.get(entry.query), entry)) byQuery.set(entry.query, entry);
  }
  return [...byQuery.values()]
    .filter((e) => e.plan !== "")
    .toSorted(
      (a, b) =>
        Number(b.candidate !== null) - Number(a.candidate !== null) ||
        (b.executionMs ?? 0) - (a.executionMs ?? 0),
    );
}
