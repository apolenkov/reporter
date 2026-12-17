"use client";

import { FileText, LayoutGrid, ListTree, Pencil } from "lucide-react";
import Link from "next/link";
import type { JSX } from "react";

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

export function ViewModeToggle({
  overviewHref,
  editHref,
  slidesHref,
  mode = "edit",
  readOnly = false,
  desktopLabels = false,
}: ViewModeToggleProps): JSX.Element {
  const t = useTranslations("common");
  // <Link> segments keep middle-click / open-in-new-tab; slides is its own route.
  const reportLabel = readOnly ? t("viewMode.report") : t("viewMode.edit");
  const labelClassName = desktopLabels ? "sr-only lg:not-sr-only" : "sr-only";
  return (
    <SegmentedToggle ariaLabel={t("viewMode.label")}>
      {overviewHref ? (
        <Link
          href={overviewHref}
          scroll={false}
          title={t("viewMode.overview")}
          aria-current={mode === "overview" ? "page" : undefined}
          className={segmentClassName(mode === "overview", {
            iconOnly: true,
            desktopLabels,
          })}
        >
          <ListTree className="h-4 w-4" aria-hidden="true" />
          <span className={labelClassName}>{t("viewMode.overview")}</span>
        </Link>
      ) : null}
      <Link
        href={editHref}
        scroll={false}
        title={reportLabel}
        aria-current={mode === "edit" ? "page" : undefined}
        className={segmentClassName(mode === "edit", {
          iconOnly: true,
          desktopLabels,
        })}
      >
        {readOnly ? (
          <FileText className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Pencil className="h-4 w-4" aria-hidden="true" />
        )}
        <span className={labelClassName}>{reportLabel}</span>
      </Link>
      <Link
        href={slidesHref}
        scroll={false}
        title={t("viewMode.slides")}
        aria-current={mode === "slides" ? "page" : undefined}
        className={segmentClassName(mode === "slides", {
          iconOnly: true,
          desktopLabels,
        })}
      >
        <LayoutGrid className="h-4 w-4" aria-hidden="true" />
        <span className={labelClassName}>{t("viewMode.slides")}</span>
      </Link>
    </SegmentedToggle>
  );
}
