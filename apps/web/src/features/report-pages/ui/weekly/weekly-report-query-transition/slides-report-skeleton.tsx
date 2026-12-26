"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { SlideSkeleton } from "../../../../slides";
import {
  ReportPageHeaderSkeleton,
  type ReportSkeletonAudience,
  SlidesTabsSkeleton,
} from "./report-page-shell-skeleton";

/** The slides page before it loads: header, tabs line, strip and slide. */
export function SlidesReportSkeleton({
  audience,
}: {
  readonly audience: ReportSkeletonAudience;
}): JSX.Element {
  const t = useTranslations("headReports");
  return (
    <div
      role="status"
      className="head-dashboard-route app-page-stack"
      aria-busy="true"
      aria-label={t("shell.loadingStatusReportAria")}
      data-testid="weekly-report-skeleton"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <ReportPageHeaderSkeleton audience={audience} view="slides" />
      <SlidesTabsSkeleton />
      <SlideSkeleton announce={false} toolbar="none" />
    </div>
  );
}
