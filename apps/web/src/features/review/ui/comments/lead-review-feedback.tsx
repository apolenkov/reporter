"use client";

import type { ReportSectionReadModel, SectionReviewView } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { leadReturnReviews } from "../../../../shared/lib/status/lead-return-reviews";
import { isModifiedNavigation } from "../../../../shared/ui/feedback/modified-navigation";
import { ReviewCommentList } from "../../../../shared/ui/feedback/review-comment-list";
import {
  focusReviewRecord,
  reviewRecordAnchor,
} from "../../../../shared/ui/feedback/review-record-focus";
import type { LeadReviewFeedbackRecord } from "../../../report-sections";

const FEEDBACK_KIND_KEYS = {
  item: "review.leadFeedback.kindItem",
  risk: "review.leadFeedback.kindRisk",
  decision: "review.leadFeedback.kindDecision",
} as const;

function FeedbackRecord({ record }: { readonly record: LeadReviewFeedbackRecord }) {
  const t = useTranslations("leadRecords");
  const kindLabel = t(FEEDBACK_KIND_KEYS[record.kind]);
  const anchor = reviewRecordAnchor(record.kind, record.id);
  return (
    <li className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-[var(--color-muted-foreground)]">
        {kindLabel} &middot; {record.productName}
      </span>
      <a
        href={`#${anchor}`}
        data-testid="review-feedback-record-link"
        onClick={(event) => {
          if (isModifiedNavigation(event)) return;
          event.preventDefault();
          focusReviewRecord(anchor);
        }}
        className="flex min-h-[var(--touch-target-min)] min-w-0 items-center break-words rounded-[var(--radius-sm)] text-sm font-medium text-[var(--color-status-at-risk-fg)] underline underline-offset-4 hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] [overflow-wrap:anywhere]"
      >
        {record.text}
      </a>
      <ReviewCommentList comments={record.comments} />
    </li>
  );
}

// A phone lists the records right below, each one a link, so it hides this one.
function ReasonNoteLink({ record }: { readonly record: LeadReviewFeedbackRecord }) {
  const t = useTranslations("leadRecords");
  const anchor = reviewRecordAnchor(record.kind, record.id);
  return (
    <a
      href={`#${anchor}`}
      data-testid="review-feedback-note-link"
      onClick={(event) => {
        if (isModifiedNavigation(event)) return;
        event.preventDefault();
        focusReviewRecord(anchor);
      }}
      className="inline-flex min-h-[var(--touch-target-min)] items-center self-start max-md:hidden rounded-[var(--radius-sm)] text-sm font-semibold text-[var(--color-primary)] underline underline-offset-4 hover:text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      {t("returnedNotice.goToNote")}
    </a>
  );
}

function FeedbackHeader({
  hasRecords,
  total,
}: {
  readonly hasRecords: boolean;
  readonly total: number;
}) {
  const t = useTranslations("leadRecords");
  return (
    <header className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      {/* Same background as the section: the badge is really the title, so it
          drops its pill padding and sits on the body text's left edge. */}
      <Badge tone="atRisk" className="px-0 py-0">
        {t("review.leadFeedback.badge")}
      </Badge>
      {/* Copy stays verdict-neutral: comments can exist pre-verdict on a
          still-submitted section, so the marker must not assert a
          resubmission that was never requested. */}
      {hasRecords ? (
        <span className="text-sm text-[var(--color-muted-foreground)] max-md:hidden">
          {t("review.leadFeedback.notesOnRecords", { count: total })}
        </span>
      ) : null}
    </header>
  );
}

function ReviewReason({
  review,
  firstRecord,
}: {
  readonly review: SectionReviewView;
  readonly firstRecord: LeadReviewFeedbackRecord | undefined;
}) {
  const t = useTranslations("leadRecords");
  return (
    <div data-testid="section-review-reason" className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-[var(--color-muted-foreground)]">
        {t("review.leadFeedback.changesRequestedBy", {
          name: review.reviewerName ?? t("review.leadFeedback.theReviewer"),
        })}
      </span>
      <p className="min-w-0 whitespace-pre-wrap break-words text-sm font-medium text-[var(--color-foreground)] [overflow-wrap:anywhere]">
        {review.comment}
      </p>
      {firstRecord ? <ReasonNoteLink record={firstRecord} /> : null}
    </div>
  );
}

interface LeadReviewFeedbackProps {
  readonly records: readonly LeadReviewFeedbackRecord[];
  readonly section?: Pick<ReportSectionReadModel, "status" | "reviews">;
}

// Lead-owned feedback is read-only: reviewers cannot compose/delete here, and
// an empty record list self-suppresses so no blank panel appears.
export function LeadReviewFeedback({
  records,
  section,
}: LeadReviewFeedbackProps): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const firstRecord = records[0];
  const reasons = leadReturnReviews(section).filter((review) => review.comment);
  if (records.length === 0 && reasons.length === 0) return null;
  const total = records.reduce((sum, record) => sum + record.comments.length, 0);

  return (
    <section
      aria-label={t("review.leadFeedback.sectionLabel")}
      data-testid="lead-review-feedback"
      className="flex flex-col gap-3 rounded-[var(--radius)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] p-4 max-md:gap-2 max-md:p-3.5"
    >
      <FeedbackHeader hasRecords={records.length > 0} total={total} />
      {reasons.map((review) => (
        <ReviewReason key={review.reviewerId} review={review} firstRecord={firstRecord} />
      ))}
      <FeedbackRecords records={records} />
    </section>
  );
}

// No records: no empty list, so the panel does not trail dead space.
function FeedbackRecords({
  records,
}: {
  readonly records: readonly LeadReviewFeedbackRecord[];
}): JSX.Element | null {
  if (records.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3">
      {records.map((record) => (
        <FeedbackRecord key={`${record.kind}-${record.id}`} record={record} />
      ))}
    </ul>
  );
}
