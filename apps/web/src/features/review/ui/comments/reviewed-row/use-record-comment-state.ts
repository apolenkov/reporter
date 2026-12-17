import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type RecordCommentView,
  REVIEW_COMMENT_MAX_LENGTH,
  reviewCommentInputSchema,
} from "@weeklyreport/shared";
import type { Dispatch, SetStateAction } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../../shared/lib/errors/mutation-error-message";
import { invalidateReview } from "../../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../../shared/lib/trpc/trpc-context";
import { useRecordCommentDraft } from "../record-comment-drafts";
import type { CommentFeedback } from "../record-comment-feedback";

interface UseRecordCommentStateResult {
  draft: string;
  characterCount: number;
  changeDraft: (value: string) => void;
  submitDraft: () => void;
  submitDisabled: boolean;
  validationError: string | undefined;
  feedback: Readonly<{ message: string; tone: "error" | "success" }> | null;
  deleteCandidate: Readonly<{
    id: string;
    reviewerId: string;
    text: string;
    createdAt: Date;
    reviewerName?: string | undefined;
  }> | null;
  setDeleteCandidate: Dispatch<
    SetStateAction<Readonly<{
      id: string;
      reviewerId: string;
      text: string;
      createdAt: Date;
      reviewerName?: string | undefined;
    }> | null>
  >;
  id: string | undefined;
  feedbackId: string;
  isCommentPending: boolean;
  deleteComment: (commentId: string) => void;
  isDeletePending: boolean;
}

// Exactly one concrete record anchors each comment.
export type RecordCommentAnchor =
  | {
      readonly itemId: string;
      readonly riskId?: never;
      readonly decisionId?: never;
    }
  | {
      readonly riskId: string;
      readonly itemId?: never;
      readonly decisionId?: never;
    }
  | {
      readonly decisionId: string;
      readonly itemId?: never;
      readonly riskId?: never;
    };

function anchorId(anchor: RecordCommentAnchor): string | undefined {
  return anchor.itemId ?? anchor.riskId ?? anchor.decisionId;
}

type CommentErrorsT = AppTranslator<"leadErrors">;

// Rejected comment content gets guidance; every other failure keeps the
// shared mutation wording.
function addCommentErrorMessage(err: unknown, t: CommentErrorsT): string {
  const fallback = t("comments.addFailed");
  const message = mutationErrorMessage(err, fallback);
  if (!(err instanceof Error) || message !== fallback) {
    return message;
  }
  return err.message.trimStart().startsWith("[") ? t("comments.rejected") : message;
}

function commentValidationError({
  draft,
  submittedText,
  validationSucceeded,
  validationAttempted,
  t,
}: {
  readonly draft: string;
  readonly submittedText: string;
  readonly validationSucceeded: boolean;
  readonly validationAttempted: boolean;
  readonly t: CommentErrorsT;
}): string | undefined {
  if (validationSucceeded || (draft.length === 0 && !validationAttempted)) {
    return undefined;
  }
  return Array.from(submittedText).length > REVIEW_COMMENT_MAX_LENGTH
    ? t("comments.tooLong", { max: REVIEW_COMMENT_MAX_LENGTH })
    : t("comments.visible");
}

interface RecordCommentMutationCallbacks {
  readonly onCommentAdded: () => void;
  readonly onMutated: () => void;
  readonly onCommentError: (err: unknown) => void;
  readonly onDeleteSuccess: () => void;
  readonly onDeleteError: (err: unknown) => void;
}

function useRecordCommentMutations(
  anchor: RecordCommentAnchor,
  {
    onCommentAdded,
    onMutated,
    onCommentError,
    onDeleteSuccess,
    onDeleteError,
  }: RecordCommentMutationCallbacks,
) {
  const trpc = useTRPC();
  const qc = useQueryClient();

  const commentMut = useMutation(
    trpc.review.comment.mutationOptions({
      onSuccess: () => {
        onCommentAdded();
        invalidateReview(qc, trpc);
        onMutated();
      },
      onError: (err: unknown) => {
        onCommentError(err);
      },
    }),
  );

  const deleteMut = useMutation(
    trpc.review.deleteComment.mutationOptions({
      onSuccess: () => {
        invalidateReview(qc, trpc);
        onMutated();
        onDeleteSuccess();
      },
      onError: (err: unknown) => {
        onDeleteError(err);
      },
    }),
  );

  return {
    submitComment: (text: string, finish: (success: boolean) => void) => {
      commentMut.mutateAsync({ ...anchor, text }).then(
        () => finish(true),
        () => finish(false),
      );
    },
    deleteComment: (commentId: string) => deleteMut.mutate({ commentId }),
    isDeletePending: deleteMut.isPending,
  };
}

function deriveCommentValidation(
  anchor: RecordCommentAnchor,
  draft: string,
  validationAttempted: boolean,
  t: CommentErrorsT,
) {
  const submittedText = draft.trim();
  const validationResult = reviewCommentInputSchema.safeParse({
    ...anchor,
    text: submittedText,
  });
  const validationError = commentValidationError({
    draft,
    submittedText,
    validationSucceeded: validationResult.success,
    validationAttempted,
    t,
  });
  return {
    submittedText,
    isValid: validationResult.success,
    validationError,
  };
}

export function useRecordCommentState(
  anchor: RecordCommentAnchor,
  currentUserId: string,
  onMutated: () => void,
): UseRecordCommentStateResult {
  const t = useTranslations("leadErrors");
  const { draft, setDraft, beginSubmission, isCommentPending } = useRecordCommentDraft(
    anchor,
    currentUserId,
  );
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [feedback, setFeedback] = useState<CommentFeedback | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<RecordCommentView | null>(null);
  const id = anchorId(anchor);
  const feedbackId = `record-comment-feedback-${id ?? "unknown"}`;
  const { submitComment, deleteComment, isDeletePending } = useRecordCommentMutations(anchor, {
    onCommentAdded: () => {
      setValidationAttempted(false);
      setFeedback({ message: t("comments.added"), tone: "success" });
    },
    onMutated,
    onCommentError: (err) => {
      const message = addCommentErrorMessage(err, t);
      setFeedback({ message, tone: "error" });
      toast.error(message);
    },
    onDeleteSuccess: () => {
      setDeleteCandidate(null);
      setFeedback({ message: t("comments.deleted"), tone: "success" });
    },
    onDeleteError: (err) => {
      const message = mutationErrorMessage(err, t("comments.deleteFailed"));
      setFeedback({ message, tone: "error" });
      toast.error(message);
    },
  });
  const { submittedText, isValid, validationError } = deriveCommentValidation(
    anchor,
    draft,
    validationAttempted,
    t,
  );
  const submitDisabled = !isValid || isCommentPending;
  const submitDraft = () => {
    setValidationAttempted(true);
    const currentResult = reviewCommentInputSchema.safeParse({
      ...anchor,
      text: submittedText,
    });
    if (!currentResult.success || isCommentPending) return;
    const finish = beginSubmission();
    if (finish) submitComment(currentResult.data.text, finish);
  };
  const changeDraft = (value: string) => {
    setDraft(value);
    setValidationAttempted(false);
    setFeedback(null);
  };
  return {
    draft,
    characterCount: Array.from(submittedText).length,
    changeDraft,
    submitDraft,
    submitDisabled,
    validationError,
    feedback,
    deleteCandidate,
    setDeleteCandidate,
    id,
    feedbackId,
    isCommentPending,
    deleteComment,
    isDeletePending,
  };
}
