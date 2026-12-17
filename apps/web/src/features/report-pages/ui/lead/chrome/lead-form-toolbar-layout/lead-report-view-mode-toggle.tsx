"use client";

import { FileText, LayoutGrid } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";

export function LeadReportViewModeToggle({
  mode,
  reportHref,
  slidesHref,
  desktopLabels,
}: {
  readonly mode: "report" | "slides";
  readonly reportHref: string;
  readonly slidesHref: string;
  readonly desktopLabels: boolean;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const labelClassName = desktopLabels ? "sr-only lg:not-sr-only" : "sr-only";
  const reportLabel = t("toolbar.report");
  const slidesLabel = t("toolbar.slides");
  return (
    <SegmentedToggle ariaLabel={t("toolbar.viewMode")}>
      <Link
        href={reportHref}
        scroll={false}
        title={reportLabel}
        aria-current={mode === "report" ? "page" : undefined}
        className={segmentClassName(mode === "report", {
          iconOnly: true,
          desktopLabels,
        })}
      >
        <FileText className="h-4 w-4" aria-hidden="true" />
        <span className={labelClassName}>{reportLabel}</span>
      </Link>
      <Link
        href={slidesHref}
        scroll={false}
        title={slidesLabel}
        aria-current={mode === "slides" ? "page" : undefined}
        className={segmentClassName(mode === "slides", {
          iconOnly: true,
          desktopLabels,
        })}
      >
        <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        <span className={labelClassName}>{slidesLabel}</span>
      </Link>
    </SegmentedToggle>
  );
}
