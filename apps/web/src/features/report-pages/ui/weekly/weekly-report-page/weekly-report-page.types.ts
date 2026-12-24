import type { ReactNode } from "react";

import type { ReportPageControls } from "../../report-page/report-page-controls";
import type { ReportPublication } from "../../report-summary/report-publication";
import type { WeeklyReportPageState } from "../use-weekly-report-page";
import type { ReportTitlePage } from "../use-weekly-report-page-effects";

export type ReadyWeeklyReportPage = Extract<WeeklyReportPageState, { kind: "ready" }>;

export interface WeeklyReportPageProps {
  readonly reportId?: string | undefined;
  readonly redirectToCanonical?: boolean | undefined;
  readonly canonicalBasePath?: string | undefined;
  readonly authorId?: string | undefined;
  readonly scope?: "product" | "lead" | undefined;
  readonly reviewIntent?: boolean | undefined;
  readonly onReviewModeChange?: ((mode: "read" | "review") => void) | undefined;
  readonly onNavigateAuthor?: ((authorId: string) => void) | undefined;
  /** The surface's own export control; the page offers its own when absent. */
  readonly exportAction?: ReactNode;
  readonly controls?: ReportPageControls | undefined;
  readonly publication?: ReportPublication | undefined;
  readonly loadingAudience?: "head" | "viewer" | undefined;
  // Names the browser tab of the loaded report.
  readonly titlePage?: ReportTitlePage | undefined;
}
