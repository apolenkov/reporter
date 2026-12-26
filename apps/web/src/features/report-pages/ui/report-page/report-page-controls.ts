import type { staleReads } from "../../../../shared/ui/feedback/stale-data/stale-reads";
import type { ReportShellUrlState } from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import type { ReportPeriod } from "../../../report-sections";

type StaleRead = NonNullable<ReturnType<typeof staleReads>>;

/** What the surface around the report gives its header: periods, view and archive. */
export interface ReportPageControls {
  readonly groupName?: string | undefined;
  readonly audience: "head" | "viewer";
  readonly periods: readonly ReportPeriod[];
  /** The addressed week where the path alone does not name it. */
  readonly currentPeriodId?: string | undefined;
  readonly urlBuilder: (periodId: string) => string;
  readonly includeArchive: boolean;
  readonly setIncludeArchive: (value: boolean) => void;
  readonly historyError: boolean;
  readonly historyLoading: boolean;
  readonly historyTruncated: boolean;
  /** The weeks loaded earlier stay in use, but the last read of them failed. */
  readonly historyStale?: StaleRead | undefined;
  /** The missing history is part of a page-wide failure, reported by the page's notice. */
  readonly historyQuiet?: boolean;
  readonly scope: "product" | "lead";
  readonly setScope: (value: "product" | "lead") => void;
  readonly slide?: ReportShellUrlState["slide"];
  readonly slidesHref: string;
  readonly reportHref: string;
  /** Set on the slides, where the header offers no way to the slides. */
  readonly view?: "slides";
}

type SurfaceFacts = Pick<
  ReportPageControls,
  | "groupName"
  | "audience"
  | "periods"
  | "currentPeriodId"
  | "historyError"
  | "historyLoading"
  | "historyTruncated"
  | "historyStale"
> & {
  readonly reportId: string;
  /** Where the surface's reports live. */
  readonly basePath: string;
  readonly urlState: ReportShellUrlState;
};

/** Under the page's stale notice the history does not repeat the failure. */
export function quietHistoryControls(
  controls: ReportPageControls,
  pageStale: boolean,
): ReportPageControls {
  if (!pageStale) return controls;
  return { ...controls, historyStale: undefined, historyQuiet: controls.historyError };
}

/** The controls of one surface: its week links keep the view and leave review behind. */
export function buildReportPageControls({
  reportId,
  basePath,
  urlState,
  ...facts
}: SurfaceFacts): ReportPageControls {
  const path = (periodId: string) => `${basePath}/${encodeURIComponent(periodId)}`;
  return {
    ...facts,
    slide: facts.audience === "viewer" ? urlState.slide : undefined,
    urlBuilder: (periodId) =>
      `${path(periodId)}${urlState.buildQuery({ review: null, slide: null })}`,
    includeArchive: urlState.includeArchive,
    setIncludeArchive: urlState.setIncludeArchive,
    scope: urlState.scope === "lead" ? "lead" : "product",
    setScope: urlState.setScope,
    slidesHref: `${path(reportId)}${urlState.buildQuery({ mode: "slides" })}`,
    reportHref: `${path(reportId)}${urlState.buildQuery({ mode: null })}`,
  };
}
