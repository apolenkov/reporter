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
  readonly labels: "icons" | "desktop" | "always";
  readonly Icon: LucideIcon;
}

function ViewModeLink({ href, label, active, labels, Icon }: ViewModeLinkProps) {
  const hidden = labels === "desktop" ? "sr-only lg:not-sr-only" : "sr-only";
  return (
    <Link
      href={href}
      scroll={false}
      title={label}
      aria-current={active ? "page" : undefined}
      className={segmentClassName(active, {
        iconOnly: labels !== "always",
        desktopLabels: labels === "desktop",
      })}
    >
      {labels !== "always" && <Icon className="h-4 w-4" aria-hidden="true" />}
      <span className={labels === "always" ? "whitespace-nowrap" : hidden}>{label}</span>
    </Link>
  );
}

interface LeadReportViewModeToggleProps {
  readonly reportHref: string;
  readonly slidesMode?: boolean;
  readonly slidesHref: string;
  readonly labels: ViewModeLinkProps["labels"];
}

export function LeadReportViewModeToggle({
  reportHref,
  slidesHref,
  slidesMode = false,
  labels,
}: LeadReportViewModeToggleProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const reportLabel = t("toolbar.report");
  const slidesLabel = t("toolbar.slides");
  return (
    <SegmentedToggle ariaLabel={t("toolbar.viewMode")} fill={labels === "always"}>
      <ViewModeLink
        href={reportHref}
        label={reportLabel}
        active={!slidesMode}
        labels={labels}
        Icon={FileText}
      />
      <ViewModeLink
        href={slidesHref}
        label={slidesLabel}
        active={slidesMode}
        labels={labels}
        Icon={LayoutGrid}
      />
    </SegmentedToggle>
  );
}
