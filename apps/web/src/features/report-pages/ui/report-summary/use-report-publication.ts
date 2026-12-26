"use client";

import { useQuery } from "@tanstack/react-query";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";

import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useStaleReadRegistration } from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import {
  findReportPublication,
  type PublicationHistory,
  type ReportPublication,
} from "./report-publication";

// The list holds the newest periods of the chosen filter only, so a closed report
// it leaves out, archived or old, is asked for by its id.
export function useReportPublication(
  history: PublicationHistory | undefined,
  report: WeeklyReportGetResponse | undefined,
): ReportPublication | undefined {
  const trpc = useTRPC();
  const shown = report?.status === "active" ? report : undefined;
  const reportId = shown?.reportId;
  const closed = shown?.archived === true || shown?.periodStatus === "published";
  const unlisted = history?.entries.every((row) => row.reportId !== reportId) === true;
  const query = useQuery({
    ...trpc.reports.compiledHistory.queryOptions({ includeArchive: true, reportId }),
    enabled: closed && unlisted,
  });
  useStaleReadRegistration("publication", {
    ...query,
    isError: closed && unlisted && query.isError,
    retryMissing: true,
  });
  useQueryErrorHandler(query, {
    event: "report.publication.load_failed",
    component: "useReportPublication",
    procedure: "reports.compiledHistory",
  });
  return findReportPublication(unlisted ? query.data : history, reportId);
}
