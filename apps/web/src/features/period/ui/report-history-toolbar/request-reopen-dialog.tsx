"use client";

import { MAX_REOPEN_REASON_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import { OfflineActionStatus } from "../../../../shared/ui/forms/offline-action-status";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";

interface RequestReopenDialogProps {
  readonly open: boolean;
  readonly pending?: boolean;
  readonly error?: string | null;
  readonly onConfirm: (reason: string | undefined) => void;
  readonly onCancel: () => void;
}

// Lead-side modal to ask Head to reopen a submitted (read-only) section.
export function RequestReopenDialog({
  open,
  ...contentProps
}: RequestReopenDialogProps): JSX.Element | null {
  // The form mounts fresh on every open, so `reason` starts empty on mount —
  // no reset effect.
  if (!open) return null;
  return <RequestReopenDialogContent {...contentProps} />;
}

// The field is disabled while sending, which drops focus; a failed submit
// hands it back so the lead can retry without re-finding the field.
function useRefocusAfterSending(pending: boolean): RefObject<HTMLTextAreaElement | null> {
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const wasPending = useRef(false);
  useEffect(() => {
    if (wasPending.current && !pending) reasonRef.current?.focus();
    wasPending.current = pending;
  }, [pending]);
  return reasonRef;
}

type RequestReopenContentProps = Omit<RequestReopenDialogProps, "open">;

function useReopenReason({ pending = false, onConfirm, onCancel }: RequestReopenContentProps) {
  const [reason, setReason] = useState("");
  const trimmedReason = reason.trim();
  const characterCount = Array.from(trimmedReason).length;
  const isTooLong = characterCount > MAX_REOPEN_REASON_LENGTH;
  // While the request is in flight nothing dismisses the window, so the submit
  // cannot be abandoned.
  const { requestClose, discardDialog } = useDiscardGuard(
    trimmedReason.length > 0,
    onCancel,
    pending,
  );
  const reasonRef = useRefocusAfterSending(pending);

  function handleConfirm() {
    if (pending || isTooLong) return;
    onConfirm(trimmedReason.length > 0 ? trimmedReason : undefined);
  }

  const field = { reason, setReason, characterCount, reasonRef };
  return { ...field, isTooLong, requestClose, discardDialog, handleConfirm };
}

interface ReopenDialogBodyProps {
  readonly form: ReturnType<typeof useReopenReason>;
  readonly pending: boolean;
  readonly error: string | null | undefined;
}

function ReopenDialogBody({ form, pending, error }: ReopenDialogBodyProps) {
  const t = useTranslations("leadPeriod");
  const { reason, characterCount, setReason, reasonRef } = form;
  return (
    <>
      <ReopenReasonField
        reason={reason}
        characterCount={characterCount}
        onChange={setReason}
        pending={pending}
        error={error}
        textareaRef={reasonRef}
      />
      <p className="mt-3 text-compact text-muted-foreground">{t("requestReopen.footnote")}</p>
      <OfflineActionStatus pending={pending} />
    </>
  );
}

function RequestReopenDialogContent(props: RequestReopenContentProps) {
  const { pending = false, error } = props;
  const t = useTranslations("leadPeriod");
  const form = useReopenReason(props);

  return (
    <>
      <FormDialog
        title={t("requestReopen.title")}
        description={t("requestReopen.description")}
        pending={pending}
        onRequestClose={form.requestClose}
        onSubmitShortcut={form.handleConfirm}
        footer={
          <ReopenDialogActions
            pending={pending}
            sendDisabled={form.isTooLong}
            onCancel={form.requestClose}
            onConfirm={form.handleConfirm}
          />
        }
      >
        <ReopenDialogBody form={form} pending={pending} error={error} />
      </FormDialog>
      {form.discardDialog}
    </>
  );
}

interface ReopenReasonFieldProps {
  readonly reason: string;
  readonly characterCount: number;
  readonly onChange: (reason: string) => void;
  readonly pending: boolean;
  readonly error: string | null | undefined;
  readonly textareaRef: RefObject<HTMLTextAreaElement | null>;
}

function ReopenReasonError({ error }: { readonly error: string | null | undefined }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-2 text-compact text-[var(--color-destructive)]">
      {error}
    </p>
  );
}

function ReopenReasonField(props: ReopenReasonFieldProps) {
  const { reason, characterCount, onChange, pending, error, textareaRef } = props;
  const t = useTranslations("leadPeriod");
  return (
    <>
      <div>
        <RecordTextareaField
          id="reopen-reason"
          label={t("requestReopen.label")}
          value={reason}
          onChange={onChange}
          placeholder={t("requestReopen.placeholder")}
          minHeightPx={80}
          characterLimit={MAX_REOPEN_REASON_LENGTH}
          characterCount={characterCount}
          fill={false}
          focusOnMount
          textareaRef={textareaRef}
          disabled={pending}
        />
      </div>
      <ReopenReasonError error={error} />
    </>
  );
}

interface ReopenDialogActionsProps {
  readonly pending: boolean;
  readonly sendDisabled: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

function ReopenDialogActions({
  pending,
  sendDisabled,
  onCancel,
  onConfirm,
}: ReopenDialogActionsProps) {
  const t = useTranslations("leadPeriod");
  const common = useTranslations("common");
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        {common("actions.cancel")}
      </Button>
      <Button
        type="button"
        onClick={onConfirm}
        disabled={sendDisabled}
        busy={pending}
        pendingLabel={t("requestReopen.sending")}
      >
        {t("requestReopen.send")}
      </Button>
      {pending ? (
        <span className="sr-only" role="status" aria-live="polite">
          {t("requestReopen.sending")}
        </span>
      ) : null}
    </DialogFooter>
  );
}
