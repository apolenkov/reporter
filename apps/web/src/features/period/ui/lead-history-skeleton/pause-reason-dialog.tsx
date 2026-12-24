"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import { getPauseReasonError } from "../../../../shared/ui/forms/pause-reason-validation";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";

// Persisted pause reasons pass through the server's safeText rule
// (section-record pausedReason); gate the confirmed trimmed value with the same
// helper the item editor uses so oversized, null-byte and invisible-only pastes
// fail visibly instead of at persistence, where one such field rejects the whole
// autosave draft.

interface PauseReasonDialogProps {
  readonly open: boolean;
  readonly preview: string;
  readonly initialReason?: string;
  readonly onConfirm: (reason: string) => void;
  readonly onCancel: () => void;
}

// Required pause-reason prompt: confirm stays disabled until non-empty.
export function PauseReasonDialog({
  open,
  ...contentProps
}: PauseReasonDialogProps): JSX.Element | null {
  // Form remounts each open so reason seeds from initialReason without a reset effect.
  if (!open) return null;
  return <PauseReasonDialogContent {...contentProps} />;
}

function usePauseReasonDraft(initialReason: string, onCancel: () => void) {
  const locale = useAppLocale();
  const [reason, setReason] = useState(initialReason);
  const trimmed = reason.trim();
  const guard = useDiscardGuard(trimmed !== initialReason.trim(), onCancel);
  const pauseReasonError = getPauseReasonError(trimmed, locale);
  return {
    reason,
    setReason,
    trimmed,
    pauseReasonError,
    // Blank still means "not entered yet"; only a typed invalid value is flagged
    // before confirm, while the item editor reports the required message on save.
    visibleError: trimmed.length === 0 ? undefined : pauseReasonError,
    // The counter must measure the value Pause actually confirms: whitespace the
    // trim discards neither reaches the server nor counts against the limit.
    savedReasonCharacterCount: Array.from(trimmed).length,
    requestClose: guard.requestClose,
    discardDialog: guard.discardDialog,
  };
}

interface PauseReasonFormProps {
  readonly preview: string;
  readonly draft: ReturnType<typeof usePauseReasonDraft>;
  readonly onConfirm: (reason: string) => void;
}

function PauseReasonForm({ preview, draft, onConfirm }: PauseReasonFormProps) {
  const t = useTranslations("leadPeriod");
  return (
    <FormDialog
      title={t("pause.title")}
      size="sm"
      onRequestClose={draft.requestClose}
      footer={
        <PauseReasonActions
          canConfirm={draft.pauseReasonError === undefined}
          onCancel={draft.requestClose}
          onConfirm={() => {
            onConfirm(draft.trimmed);
          }}
        />
      }
    >
      <p className="rounded-md border border-muted bg-surface-hover px-3 py-2 text-sm font-medium break-words text-foreground">
        {preview}
      </p>
      <PauseReasonField
        reason={draft.reason}
        characterCount={draft.savedReasonCharacterCount}
        onReasonChange={draft.setReason}
        error={draft.visibleError}
      />
    </FormDialog>
  );
}

function PauseReasonDialogContent({
  preview,
  initialReason = "",
  onConfirm,
  onCancel,
}: Omit<PauseReasonDialogProps, "open">) {
  const draft = usePauseReasonDraft(initialReason, onCancel);
  return (
    <>
      <PauseReasonForm preview={preview} draft={draft} onConfirm={onConfirm} />
      {draft.discardDialog}
    </>
  );
}

function PauseReasonField({
  reason,
  characterCount,
  onReasonChange,
  error,
}: {
  readonly reason: string;
  readonly characterCount: number;
  readonly onReasonChange: (next: string) => void;
  readonly error?: string | undefined;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="mt-4">
      <RecordTextareaField
        id="pause-reason-input"
        label={t("pause.label")}
        required
        value={reason}
        onChange={onReasonChange}
        error={error}
        placeholder={t("pause.placeholder")}
        minHeightPx={64}
        characterLimit={SAFE_TEXT_MAX_LENGTH}
        characterCount={characterCount}
        fill={false}
      />
    </div>
  );
}

function PauseReasonActions({
  canConfirm,
  onCancel,
  onConfirm,
}: {
  readonly canConfirm: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}) {
  const common = useTranslations("common");
  const t = useTranslations("leadPeriod");
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel}>
        {common("actions.cancel")}
      </Button>
      <Button type="button" disabled={!canConfirm} onClick={onConfirm}>
        {t("pause.confirm")}
      </Button>
    </DialogFooter>
  );
}
