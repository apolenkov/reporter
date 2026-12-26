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
import {
  type ChangeEvent,
  type Dispatch,
  type JSX,
  type SetStateAction,
  useId,
  useState,
} from "react";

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
        <p id={errorId} role="alert" className="mt-2 text-[var(--color-destructive)]">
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
        pendingLabel={t("review.requestChanges.requesting")}
        data-interaction-effect="mutation-required"
      >
        {t("review.requestChanges.submit")}
      </Button>
    </DialogFooter>
  );
}

// An input change command: reads the field value and passes it on.
function inputChanger(handler: (next: string) => void) {
  return (event: ChangeEvent<HTMLTextAreaElement>): void => {
    handler(event.target.value);
  };
}

// Binds a request failure message to this dialog's error slot.
function requestErrorSetter(
  setError: Dispatch<SetStateAction<ReasonError | null>>,
): (message: string) => void {
  return (message) => {
    setError({ kind: "request", message });
  };
}

function ReasonField({
  id,
  reason,
  error,
  describedBy,
  onReasonChange,
}: {
  readonly id: string;
  readonly reason: string;
  readonly error: ReasonError | null;
  readonly describedBy: string;
  readonly onReasonChange: (next: string) => void;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Field id={`${id}-reason`} label={t("review.requestChanges.reasonLabel")} required>
      <Textarea
        name="request-changes-reason"
        autoComplete="off"
        rows={4}
        value={reason}
        onChange={inputChanger(onReasonChange)}
        aria-invalid={error?.kind === "field" ? "true" : "false"}
        aria-describedby={describedBy}
        placeholder={t("review.requestChanges.placeholder")}
      />
    </Field>
  );
}

function RequestChangesForm({
  id,
  draft,
}: {
  readonly id: string;
  readonly draft: ReturnType<typeof useRequestChangesReason>;
}) {
  const { reason, error } = draft;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const counterId = `${id}-counter`;
  return (
    <Form id={id} className="flex flex-col gap-3" onSubmit={draft.submit}>
      <ReasonField
        id={id}
        reason={reason}
        error={error}
        describedBy={[hintId, error ? errorId : undefined, counterId].filter(Boolean).join(" ")}
        onReasonChange={draft.changeReason}
      />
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

// The command to send, or the message saying why the typed reason cannot be sent.
function useVerdictCommand(reportSectionId: string, version: number) {
  const t = useTranslations("leadErrors");
  return (reason: string) => {
    const command = reviewVerdictInputSchema.safeParse({
      reportSectionId,
      verdict: "changes_requested",
      version,
      comment: reason.trim(),
    });
    if (command.success) return { data: command.data };
    const isOverLimit = command.error.issues.some(
      (issue) => issue.path[0] === "comment" && issue.code === "too_big",
    );
    return {
      invalid: isOverLimit
        ? t("verdict.requestChangesOverLimit", { max: REVIEW_COMMENT_MAX_LENGTH })
        : t("verdict.requestChangesEmpty"),
    };
  };
}

// Local validation and send of the typed reason; server rejections stay inline
// with that text so nothing is lost.
function useRequestChangesReason({
  reportSectionId,
  version,
  onClose,
  onRequested,
}: Omit<RequestChangesDialogProps, "subjectName">) {
  const readCommand = useVerdictCommand(reportSectionId, version);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<ReasonError | null>(null);
  const mutation = useRequestChangesVerdict({
    onRequested,
    onClose,
    onRequestError: requestErrorSetter(setError),
  });
  const submit = () => {
    if (mutation.isPending) return;
    const command = readCommand(reason);
    if (command.data === undefined) {
      setError({ kind: "field", message: command.invalid });
      return;
    }
    setError(null);
    mutation.mutate(command.data);
  };
  const changeReason = (next: string) => {
    setReason(next);
    setError(null);
  };
  return { reason, error, isPending: mutation.isPending, changeReason, submit };
}

function RequestChangesWindow({
  id,
  title,
  draft,
  onRequestClose,
}: {
  readonly id: string;
  readonly title: string;
  readonly draft: ReturnType<typeof useRequestChangesReason>;
  readonly onRequestClose: () => void;
}) {
  return (
    <FormDialog
      title={title}
      size="sm"
      pending={draft.isPending}
      overlayTestId="request-changes-dialog"
      onRequestClose={onRequestClose}
      footer={<FormActions formId={id} isPending={draft.isPending} onCancel={onRequestClose} />}
    >
      <RequestChangesForm id={id} draft={draft} />
    </FormDialog>
  );
}

// Collects the mandatory reason before a changes_requested verdict is sent.
export function RequestChangesDialog({
  reportSectionId,
  version,
  subjectName,
  onClose,
  onRequested,
}: RequestChangesDialogProps): JSX.Element {
  const records = useTranslations("leadRecords");
  const id = useId();
  const draft = useRequestChangesReason({ reportSectionId, version, onClose, onRequested });
  const { requestClose, discardDialog } = useFormDiscardGuard({
    form: { reason: draft.reason },
    isSaving: draft.isPending,
    onClose,
  });
  const title = subjectName
    ? records("review.requestChanges.titleFrom", { name: subjectName })
    : records("review.requestChanges.title");

  return (
    <>
      <RequestChangesWindow id={id} title={title} draft={draft} onRequestClose={requestClose} />
      {discardDialog}
    </>
  );
}
