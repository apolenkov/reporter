"use client";

import { FileText, LayoutGrid, ListTree, Pencil } from "lucide-react";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { segmentClassName, SegmentedToggle } from "./segmented-toggle";

interface ViewModeToggleProps {
  readonly overviewHref?: string;
  readonly editHref: string;
  readonly slidesHref: string;
  readonly mode?: "overview" | "edit" | "slides";
  // Read-only report consumers must not promise content editing.
  readonly readOnly?: boolean;
  readonly desktopLabels?: boolean;
}

interface ViewSegmentProps {
  readonly href: string;
  readonly label: string;
  readonly current: boolean;
  readonly desktopLabels: boolean;
  readonly children: ReactNode;
}

// <Link> segments keep middle-click / open-in-new-tab; slides is its own route.
function ViewSegment({ href, label, current, desktopLabels, children }: ViewSegmentProps) {
  return (
    <Link
      href={href}
      scroll={false}
      title={label}
      aria-current={current ? "page" : undefined}
      className={segmentClassName(current, {
        iconOnly: true,
        desktopLabels,
      })}
    >
      {children}
      <span className={desktopLabels ? "sr-only lg:not-sr-only" : "sr-only"}>{label}</span>
    </Link>
  );
}

export function ViewModeToggle(props: ViewModeToggleProps): JSX.Element {
  const { overviewHref, editHref, slidesHref } = props;
  const { mode = "edit", readOnly = false, desktopLabels = false } = props;
  const t = useTranslations("common");
  const reportLabel = readOnly ? t("viewMode.report") : t("viewMode.edit");
  const ReportIcon = readOnly ? FileText : Pencil;
  const segment = (view: typeof mode) => ({ current: mode === view, desktopLabels });
  return (
    <SegmentedToggle ariaLabel={t("viewMode.label")}>
      {overviewHref ? (
        <ViewSegment href={overviewHref} label={t("viewMode.overview")} {...segment("overview")}>
          <ListTree className="h-4 w-4" aria-hidden="true" />
        </ViewSegment>
      ) : null}
      <ViewSegment href={editHref} label={reportLabel} {...segment("edit")}>
        <ReportIcon className="h-4 w-4" aria-hidden="true" />
      </ViewSegment>
      <ViewSegment href={slidesHref} label={t("viewMode.slides")} {...segment("slides")}>
        <LayoutGrid className="h-4 w-4" aria-hidden="true" />
      </ViewSegment>
    </SegmentedToggle>
  );
}
