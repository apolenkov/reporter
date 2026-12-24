"use client";

import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { type JSX, type ReactNode, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFullscreen } from "../../../../shared/hooks/browser/use-fullscreen";
import { HeadSlidesClient, SlideFullscreenButton } from "../../../slides";
import type { ReportPageControls } from "../report-page/report-page-controls";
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
  const deckRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { isFullscreen, toggle } = useFullscreen(deckRef, toggleRef, true);
  const controls: ReportPageControls = { ...top.controls, view: "slides" };
  return (
    // The same plain canvas as the report page.
    <div
      className="head-dashboard-route space-y-4"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <SlidesPageTop {...top} controls={controls} />
      <SlidesViewTabs
        controls={controls}
        fullscreen={
          <SlideFullscreenButton
            isFullscreen={isFullscreen}
            onToggle={toggle}
            buttonRef={toggleRef}
          />
        }
      />
      <HeadSlidesClient
        reportId={reportId}
        scope={controls.scope}
        {...(enableActivity === undefined ? {} : { enableActivity })}
        deckRef={deckRef}
        fullscreenToggleRef={toggleRef}
        isFullscreen={isFullscreen}
        onToggle={toggle}
      />
    </div>
  );
}
