import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import { useOpenedFromStatus } from "../../../shared/hooks/browser/use-opened-from-status";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { getClientErrorDetails } from "../../../shared/lib/errors/client-error-reporting";
import { getScalarSearchParam } from "../../../shared/lib/navigation/scalar-search-param";
import { REPORTS_LATEST_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import { type ReportTitlePage, useReportDocumentTitle } from "../../report-pages";

const STATUS_ENTRY_SOURCE_PARAM = "source";
const RECOVERY_PARAM = "recovery";
const STATUS_SOURCE_VALUE = "status";
const RECOVERY_VALUE = "1";

// Module-scope so the reference is stable across renders. The viewer strips
// one-shot Status-entry markers on every in-shell navigation.
export const VIEWER_STRIP_PARAMS: readonly string[] = [STATUS_ENTRY_SOURCE_PARAM, RECOVERY_PARAM];

// Status-entry races recover once via /reports/latest; direct and History
// failures are terminal. The page fetch shares this query key, so recovering
// here is sufficient and avoids a duplicate redirect.
export function useStatusEntryRecovery(displayedQuery: {
  readonly isError: boolean;
  readonly error: unknown;
}): boolean {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isInvalidLink =
    displayedQuery.isError && getClientErrorDetails(displayedQuery.error).isInvalidLink;
  const shouldRecover =
    isInvalidLink &&
    getScalarSearchParam(searchParams, STATUS_ENTRY_SOURCE_PARAM) === STATUS_SOURCE_VALUE &&
    getScalarSearchParam(searchParams, RECOVERY_PARAM) !== RECOVERY_VALUE;

  useEffect(() => {
    if (shouldRecover) {
      router.replace(`${REPORTS_LATEST_ROUTE}?${RECOVERY_PARAM}=${RECOVERY_VALUE}`);
    }
  }, [shouldRecover, router]);

  return shouldRecover;
}

// The tab name follows the menu: a report opened as the current one keeps that
// name. The shell calls this because it stays mounted across the Report/Slides
// switch. Slides have no report page of their own to name the tab, so it is done
// here; the document view names it from the returned page.
export function useViewerTabTitle(
  displayed: WeeklyReportGetResponse | undefined,
  mode: "form" | "slides",
): ReportTitlePage {
  const titlePage = useOpenedFromStatus(usePathname()) ? "latest" : "report";
  const onSlides = mode === "slides" && displayed?.status === "active" ? displayed : undefined;
  useReportDocumentTitle(onSlides, titlePage);
  return titlePage;
}

type ViewerQuery = Parameters<typeof useQueryErrorHandler>[0];

export function useViewerLoadErrors(
  historyQ: ViewerQuery,
  displayedQ: ViewerQuery,
  shouldRecover: boolean,
): void {
  // The mounted form/slides child reports ordinary displayedQ failures. The
  // shell owns only the recovery failure, where it replaces that child.
  useQueryErrorHandler(historyQ, {
    event: "viewerReport.compiledHistory.load_failed",
    component: "ViewerReportShell",
    procedure: "reports.compiledHistory",
  });
  useQueryErrorHandler(
    {
      isError: shouldRecover && displayedQ.isError,
      isSuccess: displayedQ.isSuccess,
      error: displayedQ.error,
    },
    {
      event: "viewerReport.get.load_failed",
      component: "ViewerReportShell",
      procedure: "weeklyReport.get",
    },
  );
}
