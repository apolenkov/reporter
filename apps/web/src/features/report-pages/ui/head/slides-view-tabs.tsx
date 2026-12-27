"use client";

import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportPageControls } from "../report-page/report-page-controls";
import { ScopeTabs, SlidesTabsFrame } from "../report-page/report-page-tabs";

/** The line under the slides header: whose slides, report or slides, and the show. */
export function SlidesViewTabs({
  controls,
  fullscreen,
}: {
  readonly controls: ReportPageControls;
  readonly fullscreen: ReactNode;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <SlidesTabsFrame
      scope={<ScopeTabs controls={controls} />}
      fullscreen={fullscreen}
      reportHref={controls.reportHref}
      slidesHref={controls.slidesHref}
      labels={{ group: t("page.viewAria"), report: t("page.report"), slides: t("page.slides") }}
      navigation
    />
  );
}
