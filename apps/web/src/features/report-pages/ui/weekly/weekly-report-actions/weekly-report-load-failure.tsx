import { type JSX, useLayoutEffect, useRef } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import type { WeeklyReportPageState } from "../use-weekly-report-page";

interface WeeklyReportLoadFailureProps {
  readonly retrying: boolean;
  readonly onRetry: () => void;
}

export function WeeklyReportLoadFailure(props: WeeklyReportLoadFailureProps): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <PageState
      title={t("notices.loadFailedTitle")}
      description={t("notices.loadFailedBody")}
      retry={{
        label: t("notices.retry"),
        retrying: props.retrying,
        onRetry: props.onRetry,
      }}
    />
  );
}

// Only an explicit viewer Retry may restore focus on the next ready report.
export function useRetryHeadingFocus(
  audience: "head" | "viewer",
  reportId: string | undefined,
  page: WeeklyReportPageState,
): () => void {
  const requestedReport = useRef<string | undefined>(undefined);
  const readyReportId = page.kind === "ready" ? page.reportId : undefined;
  useLayoutEffect(() => {
    if (readyReportId === undefined || requestedReport.current === undefined) return;
    const requested = requestedReport.current;
    requestedReport.current = undefined;
    // A reader who navigated to another report or control keeps their focus.
    if (requested !== readyReportId || document.activeElement !== document.body) return;
    const heading = document.querySelector<HTMLHeadingElement>(
      '#main-content [data-layout-key="report-page"] h1',
    );
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [readyReportId]);
  return () => {
    if (page.kind !== "failed") return;
    requestedReport.current = audience === "viewer" ? reportId : undefined;
    page.retry();
  };
}
