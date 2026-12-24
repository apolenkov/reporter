"use client";

import { type JSX, useCallback } from "react";

import { REPORTS_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import type { useReportShellUrlState } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import type { ReportPeriod } from "../../report-sections";
import { ViewerContextControls } from "./viewer-context-controls";

type ReportShellUrlState = ReturnType<typeof useReportShellUrlState>;

interface ViewerShellControlsProps {
  readonly reportId: string;
  readonly mode: "form" | "slides";
  readonly periods: readonly ReportPeriod[];
  readonly urlState: ReportShellUrlState;
  readonly historyError: boolean;
  readonly historyLoading: boolean;
  readonly historyTruncated: boolean;
}

// Owns the href derivation for the viewer chrome so the shell only forwards the
// URL state it already holds. Rendered by both viewer render paths.
export function ViewerShellControls(props: ViewerShellControlsProps): JSX.Element {
  const { reportId, mode, urlState } = props;
  const { buildQuery, includeArchive, setIncludeArchive, scope, setScope } = urlState;
  const urlBuilder = useCallback(
    (periodId: string) => `${REPORTS_ROUTE}/${encodeURIComponent(periodId)}${buildQuery({})}`,
    [buildQuery],
  );
  const reportPath = `${REPORTS_ROUTE}/${encodeURIComponent(reportId)}`;

  return (
    <ViewerContextControls
      periods={props.periods}
      reportId={reportId}
      urlBuilder={urlBuilder}
      includeArchive={includeArchive}
      setIncludeArchive={setIncludeArchive}
      scope={scope}
      setScope={setScope}
      editHref={`${reportPath}${buildQuery({ mode: null })}`}
      slidesHref={`${reportPath}${buildQuery({ mode: "slides" })}`}
      mode={mode}
      historyError={props.historyError}
      historyLoading={props.historyLoading}
      historyTruncated={props.historyTruncated}
    />
  );
}
