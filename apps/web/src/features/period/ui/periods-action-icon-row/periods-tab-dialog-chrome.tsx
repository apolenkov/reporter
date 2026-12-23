"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

export function PeriodDialogActions({
  onCancel,
  onSubmit,
  isPending,
  canSubmit,
  submitLabel,
}: {
  readonly onCancel: () => void;
  readonly onSubmit: () => void;
  readonly isPending: boolean;
  readonly canSubmit: boolean;
  readonly submitLabel: string;
}): JSX.Element {
  const tCommon = useTranslations("common");
  return (
    <DialogFooter>
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={isPending}
        data-testid="periods-create-cancel"
      >
        {tCommon("actions.cancel")}
      </Button>
      <Button
        type="button"
        onClick={onSubmit}
        disabled={!canSubmit}
        busy={isPending}
        data-testid="periods-create-submit"
      >
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}
