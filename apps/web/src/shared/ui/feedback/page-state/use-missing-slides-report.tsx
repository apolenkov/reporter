import type { JSX } from "react";

import { useQueryErrorHandler } from "../../../hooks/query/use-query-error-handler";
import { getClientErrorDetails } from "../../../lib/errors/client-error-reporting";
import { ReportNotFoundState } from "./report-states";

interface SlidesReportRead {
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly error: unknown;
  readonly data: unknown;
}

/**
 * A slides link that opens nothing replaces the whole page, header included, as the document view
 * does. The shell decides it: a deck mounted below would read the failed report again. Slides that
 * already loaded stay under the deck's own notice.
 */
export function useMissingSlidesReport(
  report: SlidesReportRead,
  mode: string,
  component: string,
): JSX.Element | null {
  const { isError, isSuccess, error, data } = report;
  const missing =
    mode === "slides" &&
    isError &&
    data === undefined &&
    getClientErrorDetails(error).isInvalidLink;
  useQueryErrorHandler(
    { isError: missing, isSuccess, error },
    { event: "reportSlides.weeklyReport.load_failed", component, procedure: "weeklyReport.get" },
  );
  return missing ? <ReportNotFoundState /> : null;
}
