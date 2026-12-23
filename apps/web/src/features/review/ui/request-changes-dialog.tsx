"use client";

import { useMutation } from "@tanstack/react-query";
import {
  REVIEW_COMMENT_MAX_LENGTH,
  reviewVerdictInputSchema,
  type ReviewVerdictResult,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { mutationErrorMessage } from "../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { FormDialog } from "../../../shared/ui/dialogs/form-dialog";
import { useFormDiscardGuard } from "../../../shared/ui/dialogs/use-discard-guard";
import { Form } from "../../../shared/ui/forms/form/form";

interface RequestChangesDialogProps {
  readonly reportSectionId: string;
  readonly version: number;
  /** Names the section owner in the dialog title when known. */
  readonly subjectName?: string | undefined;
  readonly onClose: () => void;
  readonly onRequested: (result: ReviewVerdictResult) => void;
}

// Only a rejected reason VALUE marks the field invalid; a version conflict or
// transport failure is a request outcome, announced without calling the typed
// reason bad. The explanatory hint stays described in both cases.
type ReasonErrorKind = "field" | "request";

interface ReasonError {
  readonly kind: ReasonErrorKind;
  readonly message: string;
}

interface ReasonFeedbackProps {
  readonly hintId: string;
  readonly counterId: string;
  readonly errorId: string;
  readonly reasonLength: number;
  readonly error: ReasonError | null;
}

// Hint and error are separate nodes: a rejected request must not replace the
// explanatory hint, and only the error paragraph that renders when there is a
// failure carries the live-region role.
function ReasonFeedback({ hintId, counterId, errorId, reasonLength, error }: ReasonFeedbackProps) {
  const t = useTranslations("leadRecords");
  return (
    <div className="text-compact">
      <div className="flex items-start justify-between gap-2">
        <p id={hintId} className="text-[var(--color-muted-foreground)]">
          {t("review.requestChanges.hint")}
        </p>
        <p id={counterId} className="shrink-0 text-[var(--color-muted-foreground)]">
          {reasonLength} / {REVIEW_COMMENT_MAX_LENGTH}
        </p>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-[var(--color-destructive)]">
          {error.message}
        </p>
      ) : null}
    </div>
  );
}

function useRequestChangesVerdict(args: {
  readonly onRequested: (result: ReviewVerdictResult) => void;
  readonly onClose: () => void;
  readonly onRequestError: (message: string) => void;
}) {
  const t = useTranslations("leadErrors");
  const trpc = useTRPC();
  return useMutation(
    trpc.review.verdict.mutationOptions({
      onSuccess: (result) => {
        args.onRequested(result);
        args.onClose();
      },
      onError: (err) => {
        args.onRequestError(mutationErrorMessage(err, t("verdict.requestChangesFailed")));
      },
    }),
  );
}

function FormActions({
  formId,
  isPending,
  onCancel,
}: {
  readonly formId: string;
  readonly isPending: boolean;
  readonly onCancel: () => void;
}) {
  const common = useTranslations("common");
  const t = useTranslations("leadRecords");
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel}>
        {common("actions.cancel")}
      </Button>
      <Button
        type="submit"
        form={formId}
        variant="destructive"
        busy={isPending}
        data-interaction-effect="mutation-required"
      >
        {isPending ? t("review.requestChanges.requesting") : t("review.requestChanges.submit")}
      </Button>
    </DialogFooter>
  );
}

function RequestChangesForm({
  id,
  reason,
  error,
  onReasonChange,
  onSubmit,
}: {
  readonly id: string;
  readonly reason: string;
  readonly error: ReasonError | null;
  readonly onReasonChange: (next: string) => void;
  readonly onSubmit: () => void;
}) {
  const t = useTranslations("leadRecords");
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const counterId = `${id}-counter`;
  const isFieldInvalid = error?.kind === "field";
  return (
    <Form id={id} className="flex flex-col gap-3" onSubmit={onSubmit}>
      <Field id={`${id}-reason`} label={t("review.requestChanges.reasonLabel")} required>
        <Textarea
          name="request-changes-reason"
          autoComplete="off"
          rows={4}
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
          aria-invalid={isFieldInvalid ? "true" : "false"}
          aria-describedby={[hintId, error ? errorId : undefined, counterId]
            .filter(Boolean)
            .join(" ")}
          placeholder={t("review.requestChanges.placeholder")}
        />
      </Field>
      <ReasonFeedback
        hintId={hintId}
        counterId={counterId}
        errorId={errorId}
        reasonLength={Array.from(reason.trim()).length}
        error={error}
      />
    </Form>
  );
}

// Collects the mandatory reason before a changes_requested verdict is sent.
// Server rejections stay inline with the typed text so nothing is lost.
export function RequestChangesDialog({
  reportSectionId,
  version,
  subjectName,
  onClose,
  onRequested,
}: RequestChangesDialogProps): JSX.Element {
  const t = useTranslations("leadErrors");
  const records = useTranslations("leadRecords");
  const id = useId();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ReasonError | null>(null);

  const mutation = useRequestChangesVerdict({
    onRequested,
    onClose,
    onRequestError: (message) => setError({ kind: "request", message }),
  });
  const isPending = mutation.isPending;
  const { requestClose, discardDialog } = useFormDiscardGuard({
    form: { reason },
    isSaving: isPending,
    onClose,
  });
  const submit = () => {
    if (isPending) return;
    const command = reviewVerdictInputSchema.safeParse({
      reportSectionId,
      verdict: "changes_requested",
      version,
      comment: reason.trim(),
    });
    if (!command.success) {
      const isOverLimit = command.error.issues.some(
        (issue) => issue.path[0] === "comment" && issue.code === "too_big",
      );
      setError({
        kind: "field",
        message: isOverLimit
          ? t("verdict.requestChangesOverLimit", { max: REVIEW_COMMENT_MAX_LENGTH })
          : t("verdict.requestChangesEmpty"),
      });
      return;
    }
    setError(null);
    mutation.mutate(command.data);
  };

  return (
    <>
      <FormDialog
        title={
          subjectName
            ? records("review.requestChanges.titleFrom", { name: subjectName })
            : records("review.requestChanges.title")
        }
        size="sm"
        pending={isPending}
        overlayTestId="request-changes-dialog"
        onRequestClose={requestClose}
        footer={<FormActions formId={id} isPending={isPending} onCancel={requestClose} />}
      >
        <RequestChangesForm
          id={id}
          reason={reason}
          error={error}
          onReasonChange={(next) => {
            setReason(next);
            setError(null);
          }}
          onSubmit={submit}
        />
      </FormDialog>
      {discardDialog}
    </>
  );
}
