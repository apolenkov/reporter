"use client";

import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportPageControls } from "../report-page/report-page-controls";
import { ReportPageTabLink, ScopeTabs } from "../report-page/report-page-tabs";

function ViewTabs({ controls }: { readonly controls: ReportPageControls }) {
  const t = useTranslations("headReports");
  return (
    <nav aria-label={t("page.viewAria")} className="flex gap-6">
      <ReportPageTabLink href={controls.reportHref} active={false}>
        {t("page.report")}
      </ReportPageTabLink>
      <ReportPageTabLink href={controls.slidesHref} active>
        {t("page.slides")}
      </ReportPageTabLink>
    </nav>
  );
}

/** The line under the slides header: whose slides, report or slides, and the show. */
export function SlidesViewTabs({
  controls,
  fullscreen,
}: {
  readonly controls: ReportPageControls;
  readonly fullscreen: ReactNode;
}): JSX.Element {
  return (
    <div
      data-testid="slides-view-tabs"
      data-print-hide="true"
      data-layout-key="report-context-toolbar"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1"
    >
      <ScopeTabs controls={controls} labels="slidesKey" />
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
        <ViewTabs controls={controls} />
        <div className="[&_button]:min-h-[var(--touch-target-min)] [&_button]:px-0">
          {fullscreen}
        </div>
      </div>
    </div>
  );
}
