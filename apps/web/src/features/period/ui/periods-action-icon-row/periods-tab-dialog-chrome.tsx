"use client";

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
      <h3 className="font-[family-name:var(--font-sans)] text-lg font-semibold text-[var(--color-foreground)]">
        {title}
      </h3>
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
    <div className="mt-6 flex justify-end gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={isPending}
        data-testid="periods-create-cancel"
        className="btn-press rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {tCommon("actions.cancel")}
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={!canSubmit}
        aria-busy={isPending}
        data-testid="periods-create-submit"
        className="btn-press rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitLabel}
      </button>
    </div>
  );
}
