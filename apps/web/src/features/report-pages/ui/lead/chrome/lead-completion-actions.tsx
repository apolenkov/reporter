"use client";

import { type JSX, useCallback, useId, useRef } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { SaveNowButton } from "../../../../../shared/ui/report-shell/report-breadcrumb/save-now-button";
import type { AutosaveSnapshot } from "../../../../report-sections/client";

export interface LeadCompletionActionContract {
  readonly autosave: AutosaveSnapshot;
  readonly onSubmit: () => void;
  readonly submitDisabled: boolean;
  readonly submitDisabledReason?: string | undefined;
  /** Suggested continuations the lead has not confirmed yet. */
  readonly pendingReviewCount?: number | undefined;
  readonly onReviewPending: () => void;
  readonly reviewDisabled?: boolean | undefined;
  readonly saveDisabled?: boolean | undefined;
}

interface LeadCompletionActionsProps extends LeadCompletionActionContract {
  readonly label: string;
}

export function LeadCompletionActions({
  autosave,
  onSubmit,
  submitDisabled,
  submitDisabledReason,
  pendingReviewCount = 0,
  onReviewPending,
  reviewDisabled = false,
  saveDisabled = false,
  label,
}: LeadCompletionActionsProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const reasonId = useId();
  const submitRef = useRef<HTMLButtonElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const focusSubmit = useCallback(() => {
    const target = submitRef.current;
    if (target && !target.disabled) target.focus();
    else groupRef.current?.focus();
  }, []);
  const reason = submitDisabled ? submitDisabledReason : undefined;
  return (
    <div
      ref={groupRef}
      tabIndex={-1}
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center justify-end gap-2 [&_button]:min-h-10 max-md:[&_button]:min-h-[var(--touch-target-min)] max-md:[&_button]:min-w-[var(--touch-target-min)]"
    >
      <SaveNowButton
        autosave={autosave}
        retryOnly
        disabled={saveDisabled}
        onFocusedRetryHidden={focusSubmit}
      />
      {pendingReviewCount > 0 ? (
        <button
          type="button"
          data-testid="pending-review-count"
          onClick={onReviewPending}
          disabled={reviewDisabled}
          aria-describedby={reviewDisabled && reason ? reasonId : undefined}
          className="rounded-[var(--radius-pill)] px-3 text-sm font-semibold text-[var(--color-primary)] underline underline-offset-4 transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("readiness.pendingReview", { count: pendingReviewCount })}
        </button>
      ) : null}
      <button
        ref={submitRef}
        type="button"
        className="btn-press inline-flex h-[var(--toolbar-control-h)] min-h-10 items-center justify-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)] px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
        onClick={onSubmit}
        disabled={submitDisabled}
        data-testid="lead-completion-submit"
        aria-describedby={reason ? reasonId : undefined}
      >
        {t("header.submit")}
      </button>
      {reason ? (
        <p
          id={reasonId}
          data-testid="lead-completion-disabled-reason"
          className="w-full min-w-0 break-words text-sm text-[var(--color-muted-foreground)] md:max-w-[52ch] md:text-right"
        >
          {reason}
        </p>
      ) : null}
    </div>
  );
}
