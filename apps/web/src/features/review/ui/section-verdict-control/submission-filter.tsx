"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  segmentClassName,
  SegmentedToggle,
} from "../../../../shared/ui/report-shell/segmented-toggle/segmented-toggle";

// Client-only accordion body filter (default submitted-only). Never a server
// query or read gate — header counts and portfolio still show all sections.
export type SubmissionFilter = "submitted" | "all";

const SEGMENTS: readonly { value: SubmissionFilter; labelKey: "filterSubmitted" | "filterAll" }[] =
  [
    { value: "submitted", labelKey: "filterSubmitted" },
    { value: "all", labelKey: "filterAll" },
  ];

export function SubmissionFilterToggle({
  value,
  onChange,
}: {
  readonly value: SubmissionFilter;
  readonly onChange: (next: SubmissionFilter) => void;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <SegmentedToggle ariaLabel={t("review.verdict.sectionFilter")}>
      {SEGMENTS.map((segment) => (
        <button
          key={segment.value}
          type="button"
          aria-pressed={value === segment.value}
          onClick={() => onChange(segment.value)}
          className={`${segmentClassName(value === segment.value)} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-1`}
        >
          {t(`review.verdict.${segment.labelKey}`)}
        </button>
      ))}
    </SegmentedToggle>
  );
}

// Reveal when submitted-only hides draft sections that have content — avoids
// a misleading empty accordion ("No submissions yet").
// The polite status live-region container remains mounted in the DOM so that
// text additions upon filter change are announced by assistive technologies.
// The "Show all" action button is placed outside the live region to prevent
// redundant announcement of button controls as status text.
export function DraftHiddenSignal({
  count,
  onShowAll,
}: {
  readonly count: number;
  readonly onShowAll: () => void;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  const isVisible = count > 0;
  const message = isVisible ? t("review.verdict.draftHidden", { count }) : "";

  return (
    <div
      data-testid="draft-hidden-signal"
      className={
        isVisible
          ? "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] px-4 py-3"
          : undefined
      }
    >
      <div
        role="status"
        aria-live="polite"
        className="text-sm text-[var(--color-muted-foreground)]"
      >
        {message}
      </div>
      {isVisible ? (
        <button
          type="button"
          aria-label={t("review.verdict.showAllAria")}
          onClick={onShowAll}
          className="btn-press inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-3 py-1 text-compact font-semibold text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
        >
          {t("review.verdict.showAll")}
        </button>
      ) : null}
    </div>
  );
}
