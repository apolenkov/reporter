"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../../shared/hooks/browser/use-focus-after-row-removed";
import type { SectionReviewRow } from "../../model/section-review-rows";
import { isSubmittedReviewableSection } from "../../model/section-review-rows";
import { SectionVerdictControl } from "../section-verdict-control/section-verdict-control";

function SectionAuthorLink({
  sectionId,
  authorName,
  onNavigate,
}: {
  readonly sectionId: string;
  readonly authorName: string;
  readonly onNavigate: (reportSectionId: string) => void;
}) {
  return (
    <Button
      type="button"
      variant="bare"
      onClick={() => onNavigate(sectionId)}
      className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] text-left text-compact font-semibold text-[var(--color-primary)] underline-offset-4 hover:underline"
    >
      {authorName}
    </Button>
  );
}

// In-report section verdicts for designated reviewers; no publish/lock control
// (viewer-reviewers judge only). Self-suppresses when nothing is reviewable,
// but stays mounted after the last row is actioned so focus has a target.
export function ReviewVerdictBand({
  sections,
  onMutated,
  inline = false,
  onNavigateSection,
}: {
  readonly sections: readonly SectionReviewRow[];
  readonly onMutated: () => void;
  readonly inline?: boolean;
  readonly onNavigateSection?: ((reportSectionId: string) => void) | undefined;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const actionable = sections.filter(isSubmittedReviewableSection);
  // Stays mounted after the last row is actioned; the caller keys it by report.
  const [hadRows, setHadRows] = useState(actionable.length > 0);
  if (actionable.length > 0 && !hadRows) setHadRows(true);
  const bandRef = useFocusAfterRowRemoved<HTMLElement>(actionable.length);
  if (actionable.length === 0 && !hadRows) return null;

  return (
    <section
      ref={bandRef}
      data-section-verdict=""
      tabIndex={-1}
      aria-label={inline ? t("review.verdict.sectionVerdict") : t("review.verdict.sectionReviews")}
      className={
        inline
          ? "min-w-0"
          : "flex flex-col gap-1.5 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      }
    >
      {!inline ? (
        <span className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--color-muted-foreground)]">
          {t("review.verdict.review")}
        </span>
      ) : null}
      {actionable.length === 0 ? (
        <p
          role="status"
          className="px-2.5 py-1.5 text-compact text-[var(--color-muted-foreground)]"
        >
          {t("review.verdict.noSubmitted")}
        </p>
      ) : null}
      {actionable.map((section) => (
        <div
          key={section.reportSectionId}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] bg-[var(--color-background)] px-2.5 py-1.5"
        >
          {!inline ? (
            <span className="flex min-w-0 items-center gap-2">
              {onNavigateSection ? (
                <SectionAuthorLink
                  sectionId={section.reportSectionId}
                  authorName={section.authorName}
                  onNavigate={onNavigateSection}
                />
              ) : (
                <span className="truncate text-compact font-semibold text-[var(--color-foreground)]">
                  {section.authorName}
                </span>
              )}
              <span className="text-xs text-[var(--color-muted-foreground)]">
                {t("review.verdict.submitted")}
              </span>
            </span>
          ) : null}
          <SectionVerdictControl
            reportSectionId={section.reportSectionId}
            version={section.version}
            reviews={section.reviews}
            canReview
            subjectName={section.authorName}
            onMutated={onMutated}
          />
        </div>
      ))}
    </section>
  );
}
