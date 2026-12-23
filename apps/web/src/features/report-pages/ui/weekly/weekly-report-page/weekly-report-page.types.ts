import type { ReactNode } from "react";

import type { ReportPublication } from "../../report-summary/report-publication";
import type { WeeklyReportPageState } from "../use-weekly-report-page";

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
  readonly documentActionsLeading?: ReactNode;
  readonly contextControls?: ReactNode;
  readonly contextControlsLeading?: ReactNode;
  readonly headerContextLabel?: ReactNode;
  readonly liveLabel?: string | undefined;
  readonly publication?: ReportPublication | undefined;
  readonly loadingAudience?: "head" | "viewer" | undefined;
}
