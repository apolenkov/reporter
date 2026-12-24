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

function DeleteCommentButton({
  comment,
  onDelete,
  isDeletePending,
}: {
  readonly comment: RecordCommentView;
  readonly onDelete: (commentId: string) => void;
  readonly isDeletePending: boolean;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Button
      type="button"
      variant="bare"
      className="inline-flex items-center justify-center max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] text-compact font-semibold text-[var(--color-destructive)] underline-offset-2 hover:underline"
      onClick={() => {
        onDelete(comment.id);
      }}
      disabled={isDeletePending}
      aria-label={commentDeleteLabel(comment, t)}
    >
      {t("review.comments.delete")}
    </Button>
  );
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
            <DeleteCommentButton
              comment={comment}
              onDelete={onDelete}
              isDeletePending={isDeletePending}
            />
          ) : null
        }
      />
    </div>
  );
}

interface CommentViewer {
  readonly canReview: boolean;
  readonly currentUserId: string;
  readonly isAdmin: boolean;
}

function canDeleteComment(
  comment: RecordCommentView,
  { canReview, currentUserId, isAdmin }: CommentViewer,
): boolean {
  return isAdmin || (canReview && comment.reviewerId === currentUserId);
}

type CommentState = ReturnType<typeof useRecordCommentState>;

// Retire stale confirmations, but keep in-flight deletes until they settle.
function retireStaleConfirmation(
  state: CommentState,
  comments: readonly RecordCommentView[],
  viewer: CommentViewer,
): void {
  const { deleteCandidate } = state;
  if (!deleteCandidate || state.isDeletePending) return;
  const stillDeletable = comments.some(
    (comment) => comment.id === deleteCandidate.id && canDeleteComment(comment, viewer),
  );
  if (!stillDeletable) state.setDeleteCandidate(null);
}

interface RecordComposerProps {
  readonly state: CommentState;
  readonly subject: string | undefined;
  readonly subjectReference: string | undefined;
}

function RecordComposer({ state, subject, subjectReference }: RecordComposerProps) {
  const t = useTranslations("leadRecords");
  return (
    <RecordCommentComposer
      draft={state.draft}
      characterCount={state.characterCount}
      onDraftChange={state.changeDraft}
      onSubmit={state.submitDraft}
      submitDisabled={state.submitDisabled}
      isPending={state.isCommentPending}
      {...composerLabels(subject, subjectReference, t)}
      validationError={state.validationError}
      {...(state.feedback ? { feedbackId: state.feedbackId } : {})}
    />
  );
}

interface RecordThreadProps {
  readonly state: CommentState;
  readonly comments: readonly RecordCommentView[];
  readonly viewer: CommentViewer;
}

function RecordThread({ state, comments, viewer }: RecordThreadProps) {
  if (comments.length === 0) return null;
  return (
    <RecordCommentThread
      comments={comments}
      canDelete={(comment) => canDeleteComment(comment, viewer)}
      onDelete={(commentId) => {
        state.setDeleteCandidate(comments.find((candidate) => candidate.id === commentId) ?? null);
      }}
      isDeletePending={state.isDeletePending}
    />
  );
}

function RecordDeleteDialog({ state }: { readonly state: CommentState }) {
  return (
    <CommentDeleteDialog
      candidate={state.deleteCandidate}
      isPending={state.isDeletePending}
      onConfirm={state.deleteComment}
      onCancel={() => {
        state.setDeleteCandidate(null);
      }}
    />
  );
}

interface RecordCommentsProps extends CommentViewer {
  readonly anchor: RecordCommentAnchor;
  readonly comments: readonly RecordCommentView[];
  /** Record text; makes each composer's accessible name unique in a list. */
  readonly subject?: string | undefined;
  readonly subjectReference?: string | undefined;
  readonly onMutated: () => void;
}

// Designated-reviewer comments on one record; canReview is the affordance gate
// only — the mutation re-derives group server-side (never the security boundary).
export function RecordComments(props: RecordCommentsProps): JSX.Element | null {
  const { comments, canReview } = props;
  const c = useRecordCommentState(props.anchor, props.currentUserId, props.onMutated);
  retireStaleConfirmation(c, comments, props);
  // Synthetic records cannot reach the UUID-validated mutation.
  const canCompose = canReview && c.id !== undefined && UUID_RE.test(c.id);
  if (comments.length === 0 && !canCompose) return null;
  return (
    <div className="mt-1.5 flex flex-col gap-2 pl-2 md:pl-[calc(1.25rem+0.1875rem+7.75rem+3.5rem)]">
      <RecordThread state={c} comments={comments} viewer={props} />

      <CommentFeedbackMessage feedback={c.feedback} id={c.feedbackId} />

      {canCompose ? (
        <RecordComposer
          state={c}
          subject={props.subject}
          subjectReference={props.subjectReference}
        />
      ) : null}

      <RecordDeleteDialog state={c} />
    </div>
  );
}
