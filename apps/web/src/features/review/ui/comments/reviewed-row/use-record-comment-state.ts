import { type QueryClient, useMutation, useQueryClient } from "@tanstack/react-query";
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
import type { TRPCProxy } from "../../../../../shared/lib/trpc/trpc";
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

interface ReviewClient {
  readonly trpc: TRPCProxy;
  readonly qc: QueryClient;
}

function useAddCommentMutation(
  { trpc, qc }: ReviewClient,
  { onCommentAdded, onMutated, onCommentError }: RecordCommentMutationCallbacks,
) {
  return useMutation(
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
}

function useDeleteCommentMutation(
  { trpc, qc }: ReviewClient,
  { onMutated, onDeleteSuccess, onDeleteError }: RecordCommentMutationCallbacks,
) {
  return useMutation(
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
}

function useRecordCommentMutations(
  anchor: RecordCommentAnchor,
  callbacks: RecordCommentMutationCallbacks,
) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const commentMut = useAddCommentMutation({ trpc, qc }, callbacks);
  const deleteMut = useDeleteCommentMutation({ trpc, qc }, callbacks);

  return {
    submitComment: (text: string, finish: (success: boolean) => void) => {
      commentMut.mutateAsync({ ...anchor, text }).then(
        () => {
          finish(true);
        },
        () => {
          finish(false);
        },
      );
    },
    deleteComment: (commentId: string) => {
      deleteMut.mutate({ commentId });
    },
    isDeletePending: deleteMut.isPending,
  };
}

function deriveCommentValidation(
  anchor: RecordCommentAnchor,
  { draft, validationAttempted }: { readonly draft: string; readonly validationAttempted: boolean },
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

interface SettleContext {
  readonly t: CommentErrorsT;
  readonly onMutated: () => void;
  readonly setValidationAttempted: (value: boolean) => void;
  readonly setFeedback: (feedback: CommentFeedback | null) => void;
  readonly setDeleteCandidate: (candidate: RecordCommentView | null) => void;
}

function settleCallbacks(context: SettleContext): RecordCommentMutationCallbacks {
  const { t, setFeedback } = context;
  const fail = (message: string) => {
    setFeedback({ message, tone: "error" });
    toast.error(message);
  };
  return {
    onCommentAdded: () => {
      context.setValidationAttempted(false);
      setFeedback({ message: t("comments.added"), tone: "success" });
    },
    onMutated: context.onMutated,
    onCommentError: (err) => {
      fail(addCommentErrorMessage(err, t));
    },
    onDeleteSuccess: () => {
      context.setDeleteCandidate(null);
      setFeedback({ message: t("comments.deleted"), tone: "success" });
    },
    onDeleteError: (err) => {
      fail(mutationErrorMessage(err, t("comments.deleteFailed")));
    },
  };
}

// The panel's own state and the mutations that settle it.
function useRecordCommentFeedback(
  anchor: RecordCommentAnchor,
  onMutated: () => void,
  t: CommentErrorsT,
) {
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [feedback, setFeedback] = useState<CommentFeedback | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<RecordCommentView | null>(null);
  const setters = { setValidationAttempted, setFeedback, setDeleteCandidate };
  const { submitComment, deleteComment, isDeletePending } = useRecordCommentMutations(
    anchor,
    settleCallbacks({ t, onMutated, ...setters }),
  );
  return {
    validationAttempted,
    view: { feedback, deleteCandidate, setDeleteCandidate, deleteComment, isDeletePending },
    form: { setValidationAttempted, setFeedback, submitComment },
  };
}

interface DraftActionContext {
  readonly anchor: RecordCommentAnchor;
  readonly submittedText: string;
  readonly isCommentPending: boolean;
  readonly setDraft: (value: string) => void;
  readonly beginSubmission: () => ((success: boolean) => void) | null;
  readonly setValidationAttempted: (value: boolean) => void;
  readonly setFeedback: (feedback: CommentFeedback | null) => void;
  readonly submitComment: (text: string, finish: (success: boolean) => void) => void;
}

function createDraftActions(context: DraftActionContext) {
  return {
    changeDraft: (value: string) => {
      context.setDraft(value);
      context.setValidationAttempted(false);
      context.setFeedback(null);
    },
    submitDraft: () => {
      context.setValidationAttempted(true);
      const currentResult = reviewCommentInputSchema.safeParse({
        ...context.anchor,
        text: context.submittedText,
      });
      if (!currentResult.success || context.isCommentPending) return;
      const finish = context.beginSubmission();
      if (finish) context.submitComment(currentResult.data.text, finish);
    },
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
  const { validationAttempted, view, form } = useRecordCommentFeedback(anchor, onMutated, t);
  const id = anchorId(anchor);
  const feedbackId = `record-comment-feedback-${id ?? "unknown"}`;
  const validation = deriveCommentValidation(anchor, { draft, validationAttempted }, t);
  const { submittedText, isValid, validationError } = validation;
  const submitDisabled = !isValid || isCommentPending;
  const draftContext = { anchor, submittedText, isCommentPending, setDraft, beginSubmission };
  const actions = createDraftActions({ ...draftContext, ...form });
  const characterCount = Array.from(submittedText).length;
  const state = { draft, characterCount, ...actions, submitDisabled, validationError };
  return { ...state, ...view, id, feedbackId, isCommentPending };
}
