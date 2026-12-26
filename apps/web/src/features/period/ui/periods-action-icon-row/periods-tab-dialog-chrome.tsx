"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { DialogFooter } from "@weeklyreport/ui/components/ui/dialog";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

function CancelButton({
  onCancel,
  isPending,
}: {
  readonly onCancel: () => void;
  readonly isPending: boolean;
}) {
  const tCommon = useTranslations("common");
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onCancel}
      disabled={isPending}
      data-testid="periods-create-cancel"
    >
      {tCommon("actions.cancel")}
    </Button>
  );
}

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
  readonly submitLabel: { readonly idle: string; readonly pending: string };
}): JSX.Element {
  return (
    <DialogFooter>
      <CancelButton onCancel={onCancel} isPending={isPending} />
      <Button
        type="button"
        onClick={onSubmit}
        disabled={!canSubmit}
        busy={isPending}
        pendingLabel={submitLabel.pending}
        data-testid="periods-create-submit"
      >
        {submitLabel.idle}
      </Button>
    </DialogFooter>
  );
}
