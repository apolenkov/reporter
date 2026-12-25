"use client";

import { useQueryClient } from "@tanstack/react-query";

import { useTRPC } from "../trpc/trpc-context";

/**
 * One "Retry" repeats every read a report's stale notice speaks for: the report,
 * the week history and the acknowledgement rosters.
 */
export function useReportRefresh(): () => void {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () => {
    const active = { type: "active" } as const;
    void qc.refetchQueries(trpc.weeklyReport.get.pathFilter(active));
    void qc.refetchQueries(trpc.reports.compiledHistory.pathFilter(active));
    void qc.refetchQueries(trpc.review.acknowledgements.pathFilter(active));
  };
}
