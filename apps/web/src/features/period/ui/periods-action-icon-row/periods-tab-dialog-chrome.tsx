"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { ReactNode, RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { DialogSurface } from "../../../../shared/ui/dialogs/dialog-surface";

export function PeriodDialogSurface({
  mode,
  title,
  description,
  onCancel,
  surfaceRef,
  children,
}: {
  readonly mode: "create" | "edit";
  readonly title: string;
  readonly description: string;
  readonly onCancel: () => void;
  readonly surfaceRef: RefObject<HTMLDivElement | null>;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <DialogSurface
      surfaceRef={surfaceRef}
      onDismiss={onCancel}
      surfaceClassName="animate-scale-in mx-4 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-popover)] p-6 shadow-xl"
      ariaLabel={title}
      testId="periods-create-dialog"
      mode={mode}
    >
      <h3 className="text-lg font-semibold text-[var(--color-foreground)]">{title}</h3>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{description}</p>
      {children}
    </DialogSurface>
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
  readonly submitLabel: string;
}): JSX.Element {
  const tCommon = useTranslations("common");
  return (
    <div className="sticky -bottom-6 -mx-6 -mb-6 mt-6 flex flex-wrap justify-end gap-3 border-t border-[var(--color-border)] bg-[var(--color-popover)] px-6 pt-3 pb-6">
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
    </div>
  );
}
