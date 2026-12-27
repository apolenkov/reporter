"use client";

import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { type JSX, type ReactNode, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFullscreen } from "../../../../shared/hooks/browser/use-fullscreen";
import { PageStaleContext } from "../../../../shared/ui/feedback/stale-data/page-stale";
import { HeadSlidesClient, SlideFullscreenButton } from "../../../slides";
import { quietHistoryControls, type ReportPageControls } from "../report-page/report-page-controls";
import { ReportPageHeader } from "../report-page/report-page-header";
import type { ReportPageStatusProps } from "../report-page/report-page-status";
import type { ReportPublication } from "../report-summary/report-publication";
import { SlidesViewTabs } from "./slides-view-tabs";

interface SlidesPageProps {
  readonly reportId: string;
  readonly report: WeeklyReportGetResponse | undefined;
  readonly loading: boolean;
  readonly controls: ReportPageControls;
  readonly publication: ReportPublication | undefined;
  /** Publish and export: what the reader may do with the report. */
  readonly actions: ReactNode;
  /** Off for readers who may not ask for the live activity. */
  readonly enableActivity?: boolean;
}

type ActiveReport = Extract<WeeklyReportGetResponse, { status: "active" }>;

function reportStatus(
  report: ActiveReport,
  publication: ReportPublication | undefined,
): ReportPageStatusProps {
  return {
    periodStatus: report.periodStatus,
    archived: report.archived,
    submitted: report.submissionCount,
    total: report.totalLeads,
    publicationReadiness: report.publicationReadiness,
    publication,
  };
}

function SlidesPageTop({
  report,
  loading,
  controls,
  publication,
  actions,
}: Omit<SlidesPageProps, "reportId" | "enableActivity">): JSX.Element {
  const t = useTranslations("headReports");
  const active = report?.status === "active" ? report : undefined;
  const pending = loading ? "loading" : undefined;
  return (
    <ReportPageHeader
      periodStart={active?.periodStart}
      periodLabel={t("shell.statusReport")}
      controls={controls}
      status={active ? reportStatus(active, publication) : pending}
      hint={undefined}
      actions={actions}
    />
  );
}

/** The slides under the same header as the report they show. */
export function SlidesPage({ reportId, enableActivity, ...top }: SlidesPageProps): JSX.Element {
  const { header, controls, onNoticeChange } = useSlidesHeader(top);
  const deckRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { isFullscreen, toggle } = useFullscreen(deckRef, { focusOnExitRef: toggleRef });
  const button = { isFullscreen, onToggle: toggle, buttonRef: toggleRef };
  const showButton = <SlideFullscreenButton {...button} />;
  return (
    // The same plain canvas as the report page.
    <div
      className="head-dashboard-route app-page-stack"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      {header}
      <SlidesViewTabs controls={controls} fullscreen={showButton} />
      <HeadSlidesClient
        onNoticeChange={onNoticeChange}
        reportId={reportId}
        scope={controls.scope}
        slide={controls.slide}
        {...(enableActivity === undefined ? {} : { enableActivity })}
        deckRef={deckRef}
        fullscreenToggleRef={toggleRef}
        isFullscreen={isFullscreen}
        onToggle={toggle}
      />
    </div>
  );
}

function useSlidesHeader(top: Omit<SlidesPageProps, "reportId" | "enableActivity">) {
  const [pageStale, onNoticeChange] = useState(false);
  const controls = quietHistoryControls({ ...top.controls, view: "slides" }, pageStale);
  const header = (
    <PageStaleContext.Provider value={pageStale}>
      <SlidesPageTop {...top} controls={controls} />
    </PageStaleContext.Provider>
  );
  return { header, controls, onNoticeChange };
}
