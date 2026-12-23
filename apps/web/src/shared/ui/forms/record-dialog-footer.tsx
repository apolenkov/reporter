"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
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
  readonly sticky?: boolean | undefined;
}

export function RecordDialogFooter({
  saveLabel,
  onCancel,
  onSave,
  onSaveAndAddAnother,
  onDelete,
  saveDisabled = false,
  savePending = false,
  sticky = false,
}: RecordDialogFooterProps): JSX.Element {
  const common = useTranslations("common");
  const t = useTranslations("leadRecords");
  // Sticky offsets measure from the padding edge, so -bottom-* cancels the
  // surface's p-4 / md:p-6 and the bar ends flush with the dialog bottom.
  return (
    <div
      className={
        sticky
          ? "sticky -bottom-4 -mx-4 -mb-4 mt-5 flex flex-wrap justify-end gap-3 border-t bg-[var(--color-popover)] px-4 pb-4 pt-3 md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6 md:pb-6"
          : "mt-5 flex flex-wrap justify-end gap-3"
      }
    >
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
    </div>
  );
}
