"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

interface RecordDialogFooterProps {
  readonly saveLabel: string;
  readonly onCancel: () => void;
  readonly onSave: () => void;
  readonly onSaveAndAddAnother?: (() => void) | undefined;
  readonly onDelete?: (() => void) | undefined;
  readonly saveDisabled?: boolean | undefined;
  readonly savePending?: boolean | undefined;
}

function DeleteButton({ onDelete }: { readonly onDelete: () => void }) {
  const common = useTranslations("common");
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="touch"
      className="mr-auto"
      onClick={onDelete}
    >
      {common("actions.delete")}
    </Button>
  );
}

function AddAnotherButton({
  onClick,
  disabled,
}: {
  readonly onClick: () => void;
  readonly disabled: boolean;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Button type="button" variant="outline" size="touch" onClick={onClick} disabled={disabled}>
      {t("shared.forms.saveAndAddAnother")}
    </Button>
  );
}

function SaveButton({
  saveLabel,
  onSave,
  saveDisabled,
  savePending,
}: Pick<RecordDialogFooterProps, "saveLabel" | "onSave"> & {
  readonly saveDisabled: boolean;
  readonly savePending: boolean;
}) {
  const t = useTranslations("leadRecords");
  return (
    <>
      <Button
        type="button"
        size="touch"
        onClick={onSave}
        disabled={saveDisabled}
        busy={savePending}
        pendingLabel={t("shared.forms.saving")}
      >
        {saveLabel}
      </Button>
      {savePending ? (
        <span className="sr-only" role="status" aria-live="polite">
          {t("shared.forms.saving")}
        </span>
      ) : null}
    </>
  );
}

export function RecordDialogFooter({
  saveLabel,
  onCancel,
  onSave,
  onSaveAndAddAnother,
  onDelete,
  saveDisabled = false,
  savePending = false,
}: RecordDialogFooterProps): JSX.Element {
  const common = useTranslations("common");
  return (
    <DialogFooter>
      {onDelete ? <DeleteButton onDelete={onDelete} /> : null}
      <Button type="button" variant="outline" size="touch" onClick={onCancel}>
        {common("actions.cancel")}
      </Button>
      {onSaveAndAddAnother ? (
        <AddAnotherButton onClick={onSaveAndAddAnother} disabled={saveDisabled || savePending} />
      ) : null}
      <SaveButton {...{ saveLabel, onSave, saveDisabled, savePending }} />
    </DialogFooter>
  );
}
