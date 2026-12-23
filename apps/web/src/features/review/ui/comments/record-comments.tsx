"use client";

import type { RecordCommentView } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { shortItemLabel } from "../../../../shared/lib/format/short-label";
import { ReviewCommentList } from "../../../../shared/ui/feedback/review-comment-list";
import { RecordCommentComposer } from "./record-comment-composer";
import { CommentDeleteDialog, CommentFeedbackMessage } from "./record-comment-feedback";
import {
  type RecordCommentAnchor,
  useRecordCommentState,
} from "./reviewed-row/use-record-comment-state";

export type { RecordCommentAnchor };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function commentDeleteLabel(comment: RecordCommentView, t: AppTranslator<"leadRecords">): string {
  const author = comment.reviewerName ?? t("shared.feedback.reviewer");
  const shortened = shortItemLabel(comment.text);
  return shortened
    ? t("review.comments.deleteByWithExcerpt", { author, shortened })
    : t("review.comments.deleteBy", { author });
}

// Subject-specific accessible names keep repeated composers distinguishable.
function composerLabels(
  subject: string | undefined,
  subjectReference: string | undefined,
  t: AppTranslator<"leadRecords">,
) {
  if (!subject) return {};
  const reference = subjectReference ? ` (${subjectReference})` : "";
  const excerpt = `${shortItemLabel(subject)}${reference}`;
  return {
    label: t("review.comments.addOn", { excerpt }),
    submitLabel: t("review.comments.commentOn", { excerpt }),
  };
}

interface RecordCommentThreadProps {
  readonly comments: readonly RecordCommentView[];
  // Self-delete needs current canReview (no dead affordance after revoke);
  // admin deletes anywhere.
  readonly canDelete: (comment: RecordCommentView) => boolean;
  readonly onDelete: (commentId: string) => void;
  readonly isDeletePending: boolean;
}

function RecordCommentThread({
  comments,
  canDelete,
  onDelete,
  isDeletePending,
}: RecordCommentThreadProps) {
  const t = useTranslations("leadRecords");
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold uppercase tracking-[0.09em] text-[var(--color-muted-foreground)]">
        {t("review.comments.noteCount", { count: comments.length })}
      </span>
      <ReviewCommentList
        comments={comments}
        renderAction={(comment) =>
          canDelete(comment) ? (
            <Button
              type="button"
              variant="bare"
              className="inline-flex items-center justify-center max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] text-compact font-semibold text-[var(--color-destructive)] underline-offset-2 hover:underline"
              onClick={() => onDelete(comment.id)}
              disabled={isDeletePending}
              aria-label={commentDeleteLabel(comment, t)}
            >
              {t("review.comments.delete")}
            </Button>
          ) : null
        }
      />
    </div>
  );
}

function canDeleteComment(
  comment: RecordCommentView,
  canReview: boolean,
  currentUserId: string,
  isAdmin: boolean,
): boolean {
  return isAdmin || (canReview && comment.reviewerId === currentUserId);
}

// Designated-reviewer comments on one record; canReview is the affordance gate
// only — the mutation re-derives group server-side (never the security boundary).
export function RecordComments({
  anchor,
  comments,
  canReview,
  currentUserId,
  isAdmin,
  subject,
  subjectReference,
  onMutated,
}: {
  readonly anchor: RecordCommentAnchor;
  readonly comments: readonly RecordCommentView[];
  readonly canReview: boolean;
  readonly currentUserId: string;
  readonly isAdmin: boolean;
  /** Record text; makes each composer's accessible name unique in a list. */
  readonly subject?: string | undefined;
  readonly subjectReference?: string | undefined;
  readonly onMutated: () => void;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const c = useRecordCommentState(anchor, currentUserId, onMutated);
  const { id, feedback, feedbackId, deleteCandidate } = c;
  // Retire stale confirmations, but keep in-flight deletes until they settle.
  if (
    deleteCandidate &&
    !c.isDeletePending &&
    !comments.some(
      (comment) =>
        comment.id === deleteCandidate.id &&
        canDeleteComment(comment, canReview, currentUserId, isAdmin),
    )
  )
    c.setDeleteCandidate(null);
  // Synthetic records cannot reach the UUID-validated mutation.
  const canCompose = canReview && id !== undefined && UUID_RE.test(id);
  const hasComments = comments.length > 0;
  if (!hasComments && !canCompose) return null;
  const requestDelete = (commentId: string) => {
    c.setDeleteCandidate(comments.find((candidate) => candidate.id === commentId) ?? null);
  };
  return (
    <div className="mt-1.5 flex flex-col gap-2 pl-2 md:pl-[calc(1.25rem+0.1875rem+7.75rem+3.5rem)]">
      {hasComments ? (
        <RecordCommentThread
          comments={comments}
          canDelete={(comment) => canDeleteComment(comment, canReview, currentUserId, isAdmin)}
          onDelete={requestDelete}
          isDeletePending={c.isDeletePending}
        />
      ) : null}

      <CommentFeedbackMessage feedback={feedback} id={feedbackId} />

      {canCompose ? (
        <RecordCommentComposer
          draft={c.draft}
          characterCount={c.characterCount}
          onDraftChange={c.changeDraft}
          onSubmit={c.submitDraft}
          submitDisabled={c.submitDisabled}
          isPending={c.isCommentPending}
          {...composerLabels(subject, subjectReference, t)}
          validationError={c.validationError}
          {...(feedback ? { feedbackId } : {})}
        />
      ) : null}

      <CommentDeleteDialog
        candidate={deleteCandidate}
        isPending={c.isDeletePending}
        onConfirm={c.deleteComment}
        onCancel={() => c.setDeleteCandidate(null)}
      />
    </div>
  );
}
