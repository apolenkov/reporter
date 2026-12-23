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
  const t = useTranslations("leadRecords");
  return (
    <DialogFooter>
      {onDelete ? (
        <Button
          type="button"
          variant="destructive-outline"
          size="touch"
          className="mr-auto"
          onClick={onDelete}
        >
          {common("actions.delete")}
        </Button>
      ) : null}
      <Button type="button" variant="outline" size="touch" onClick={onCancel}>
        {common("actions.cancel")}
      </Button>
      {onSaveAndAddAnother ? (
        <Button
          type="button"
          variant="outline"
          size="touch"
          onClick={onSaveAndAddAnother}
          disabled={saveDisabled || savePending}
        >
          {t("shared.forms.saveAndAddAnother")}
        </Button>
      ) : null}
      <Button
        type="button"
        size="touch"
        onClick={onSave}
        disabled={saveDisabled}
        busy={savePending}
      >
        {savePending ? t("shared.forms.saving") : saveLabel}
      </Button>
      {savePending ? (
        <span className="sr-only" role="status" aria-live="polite">
          {t("shared.forms.saving")}
        </span>
      ) : null}
    </DialogFooter>
  );
}
