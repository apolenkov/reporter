"use client";

import {
  createContext,
  type JSX,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** One failed refresh whose data stays on screen: its load time, whether a retry runs, and how to repeat it. */
export interface StaleReadEntry {
  readonly updatedAt: number;
  readonly retrying: boolean;
  readonly retry: () => void;
  /** Names what never loaded; only when nothing beside the retry says it already. */
  readonly missing?: string | undefined;
}

interface StaleReadSource {
  readonly retryMissing?: boolean;
  /** Says beside the shared retry what is missing while this read has no data. */
  readonly missingLabel?: string;
  /** Above zero once a fetch failed; a missing read keeps its retry while it repeats. */
  readonly errorUpdateCount?: number;
  readonly isError: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
  /**
   * The failed fetch asked for the next page: the loaded list is untouched and the
   * panel's own paging control names that failure, so the page notice stays quiet.
   */
  readonly isFetchNextPageError?: boolean;
}

type ReportRead = (id: string, entry: StaleReadEntry | null) => void;

const EMPTY_ENTRIES: ReadonlyMap<string, StaleReadEntry> = new Map();

const ReportStaleReadContext = createContext<ReportRead | null>(null);
const StaleReadEntriesContext = createContext<ReadonlyMap<string, StaleReadEntry>>(EMPTY_ENTRIES);

// A repeated fetch without data, running or paused offline, is no longer an error
// for the query, so the earlier failure keeps its retry button until the answer.
export function isMissingRead(
  read: Pick<StaleReadSource, "data" | "isError" | "errorUpdateCount">,
): boolean {
  return read.data === undefined && (read.isError || (read.errorUpdateCount ?? 0) > 0);
}

function isStaleRead(read: StaleReadSource): boolean {
  return read.isError && read.data !== undefined && read.isFetchNextPageError !== true;
}

/**
 * Publishes a failing-but-kept read of a nested panel to the one stale notice of the
 * enclosing `StaleReadsProvider`; outside a provider the report goes nowhere.
 */
export function useStaleReadRegistration(id: string, read: StaleReadSource): void {
  const report = useContext(ReportStaleReadContext);
  const refetchRef = useRef(read.refetch);
  useEffect(() => {
    refetchRef.current = read.refetch;
  });
  const retry = useCallback(() => {
    void refetchRef.current();
  }, []);
  const stale = isStaleRead(read) || (read.retryMissing === true && isMissingRead(read));
  const dataUpdatedAt = read.data === undefined ? 0 : read.dataUpdatedAt;
  const missing = read.data === undefined ? read.missingLabel : undefined;
  const { isFetching } = read;

  useEffect(() => {
    if (report === null) return;
    report(id, stale ? { updatedAt: dataUpdatedAt, retrying: isFetching, retry, missing } : null);
  }, [report, id, stale, dataUpdatedAt, isFetching, retry, missing]);

  useEffect(() => {
    if (report === null) return;
    return () => {
      report(id, null);
    };
  }, [report, id]);
}

/** True inside a `StaleReadsProvider`: its one notice speaks for the failed refreshes here. */
export function useStaleReadsCovered(): boolean {
  return useContext(ReportStaleReadContext) !== null;
}

/** Every read reported to the nearest provider; empty outside one. */
export function useStaleReadEntries(): readonly StaleReadEntry[] {
  const entries = useContext(StaleReadEntriesContext);
  return useMemo(() => [...entries.values()], [entries]);
}

function reportedEntryEquals(previous: StaleReadEntry | undefined, entry: StaleReadEntry): boolean {
  if (previous === undefined) return false;
  return (
    previous.updatedAt === entry.updatedAt &&
    previous.retrying === entry.retrying &&
    previous.retry === entry.retry &&
    previous.missing === entry.missing
  );
}

// Reports arrive from effects on every committed read state; an unchanged report
// must keep the same map so the notice never re-renders the subtree in a loop.
function withReport(
  current: ReadonlyMap<string, StaleReadEntry>,
  id: string,
  entry: StaleReadEntry | null,
): ReadonlyMap<string, StaleReadEntry> {
  const previous = current.get(id);
  if (entry === null) {
    if (previous === undefined) return current;
    const dropped = new Map(current);
    dropped.delete(id);
    return dropped;
  }
  if (reportedEntryEquals(previous, entry)) return current;
  const next = new Map(current);
  next.set(id, entry);
  return next;
}

/** Collects the stale reads of nested panels so one notice can cover them all. */
export function StaleReadsProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  const [entries, setEntries] = useState<ReadonlyMap<string, StaleReadEntry>>(EMPTY_ENTRIES);

  const report = useCallback<ReportRead>((id, entry) => {
    setEntries((current) => withReport(current, id, entry));
  }, []);

  return (
    <ReportStaleReadContext.Provider value={report}>
      <StaleReadEntriesContext.Provider value={entries}>
        {children}
      </StaleReadEntriesContext.Provider>
    </ReportStaleReadContext.Provider>
  );
}

/** Two reads behind one missing thing name it once. */
function missingNames(reads: readonly StaleReadEntry[]): string | undefined {
  const names = new Set(reads.flatMap((read) => read.missing ?? []));
  return names.size === 0 ? undefined : [...names].join(" · ");
}

/** Fold a panel's own failure and its registered reads into a single retry. */
export function useCombinedStaleRead(own?: StaleReadEntry): StaleReadEntry | undefined {
  const nested = useStaleReadEntries();
  if (nested.length === 0) return own;
  const reads = own ? [own, ...nested] : nested;
  // Missing panels join the retry without supplying a fictitious timestamp.
  const loaded = reads.filter((read) => read.updatedAt > 0);
  return {
    updatedAt: loaded.length === 0 ? 0 : Math.min(...loaded.map((read) => read.updatedAt)),
    missing: missingNames(reads),
    retrying: reads.some((read) => read.retrying),
    retry: () => {
      for (const read of reads) read.retry();
    },
  };
}
