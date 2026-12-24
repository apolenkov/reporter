"use client";

import { FileText, LayoutGrid, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";

interface ViewModeLinkProps {
  readonly href: string;
  readonly label: string;
  readonly active: boolean;
  readonly desktopLabels: boolean;
  readonly Icon: LucideIcon;
}

function ViewModeLink({ href, label, active, desktopLabels, Icon }: ViewModeLinkProps) {
  return (
    <Link
      href={href}
      scroll={false}
      title={label}
      aria-current={active ? "page" : undefined}
      className={segmentClassName(active, {
        iconOnly: true,
        desktopLabels,
      })}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      <span className={desktopLabels ? "sr-only lg:not-sr-only" : "sr-only"}>{label}</span>
    </Link>
  );
}

interface LeadReportViewModeToggleProps {
  readonly mode: "report" | "slides";
  readonly reportHref: string;
  readonly slidesHref: string;
  readonly desktopLabels: boolean;
}

export function LeadReportViewModeToggle({
  mode,
  reportHref,
  slidesHref,
  desktopLabels,
}: LeadReportViewModeToggleProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const reportLabel = t("toolbar.report");
  const slidesLabel = t("toolbar.slides");
  return (
    <SegmentedToggle ariaLabel={t("toolbar.viewMode")}>
      <ViewModeLink
        href={reportHref}
        label={reportLabel}
        active={mode === "report"}
        desktopLabels={desktopLabels}
        Icon={FileText}
      />
      <ViewModeLink
        href={slidesHref}
        label={slidesLabel}
        active={mode === "slides"}
        desktopLabels={desktopLabels}
        Icon={LayoutGrid}
      />
    </SegmentedToggle>
  );
}
