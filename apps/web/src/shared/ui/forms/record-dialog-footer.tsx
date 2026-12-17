"use client";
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
        <button
          type="button"
          onClick={onDelete}
          className="btn-press mr-auto inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-destructive)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--color-destructive)] transition-colors hover:bg-[var(--color-destructive-surface-subtle)] md:min-h-[40px]"
        >
          {common("actions.delete")}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onCancel}
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] md:min-h-[40px]"
      >
        {common("actions.cancel")}
      </button>
      {onSaveAndAddAnother ? (
        <button
          type="button"
          onClick={onSaveAndAddAnother}
          disabled={saveDisabled || savePending}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[40px]"
        >
          {t("shared.forms.saveAndAddAnother")}
        </button>
      ) : null}
      <button
        type="button"
        onClick={onSave}
        disabled={saveDisabled || savePending}
        aria-busy={savePending || undefined}
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-brand-accent)] disabled:cursor-not-allowed disabled:opacity-50 md:min-h-[40px]"
      >
        {savePending ? t("shared.forms.saving") : saveLabel}
      </button>
      {savePending ? (
        <span className="sr-only" role="status" aria-live="polite">
          {t("shared.forms.saving")}
        </span>
      ) : null}
    </div>
  );
}
