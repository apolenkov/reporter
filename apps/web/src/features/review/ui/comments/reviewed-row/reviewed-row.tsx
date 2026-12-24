"use client";

import type { RecordCommentView } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { AccordionReviewContext } from "../../../model/report-review-model";
import type { RecordCommentAnchor } from "../record-comments";
import { RecordComments } from "../record-comments";

interface RowProps {
  readonly review: AccordionReviewContext | undefined;
  readonly anchor: RecordCommentAnchor;
  readonly subject: string;
  readonly record: {
    readonly comments?: readonly RecordCommentView[];
    readonly canReview?: boolean;
  };
  readonly children: ReactNode;
}

export function ReviewedRow({ review, anchor, record, subject, children }: RowProps): JSX.Element {
  const t = useTranslations("leadRecords");
  // Mount comment controls only when comments exist or the record is reviewable.
  const hasReviewContent = (record.comments?.length ?? 0) > 0 || (record.canReview ?? false);
  return (
    <>
      {children}
      {review && hasReviewContent ? (
        <RecordComments
          key={review.currentUserId}
          anchor={anchor}
          comments={record.comments ?? []}
          canReview={record.canReview ?? false}
          currentUserId={review.currentUserId}
          isAdmin={review.isAdmin}
          subject={subject}
          subjectReference={
            anchor.riskId ? t("review.comments.subjectRisk", { id: anchor.riskId }) : undefined
          }
          onMutated={review.onMutated}
        />
      ) : null}
    </>
  );
}
