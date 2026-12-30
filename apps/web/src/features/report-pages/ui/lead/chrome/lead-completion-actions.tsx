"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useCallback, useId, useRef } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { SaveNowButton } from "../../../../../shared/ui/report-shell/report-breadcrumb/save-now-button";
import type { AutosaveSnapshot } from "../../../../report-sections/client";

export const LEAD_SUBMIT_CLASS =
  "min-h-[var(--touch-target-min)] max-w-full rounded-[var(--radius-md)] whitespace-normal";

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
  readonly review?: boolean;
}

type PendingReviewProps = Pick<
  LeadCompletionActionContract,
  | "pendingReviewCount"
  | "onReviewPending"
  | "reviewDisabled"
  | "submitDisabled"
  | "submitDisabledReason"
> & { readonly reasonId: string };

function PendingReviewButton({
  pendingReviewCount = 0,
  onReviewPending,
  reviewDisabled = false,
  submitDisabled,
  submitDisabledReason,
  reasonId,
}: PendingReviewProps) {
  const t = useTranslations("leadHeader");
  const reason = submitDisabled ? submitDisabledReason : undefined;
  return pendingReviewCount > 0 ? (
    <Button
      variant="bare"
      type="button"
      data-testid="pending-review-count"
      onClick={onReviewPending}
      disabled={reviewDisabled}
      aria-describedby={reviewDisabled && reason ? reasonId : undefined}
      className="rounded-[var(--radius-pill)] px-3 text-sm font-semibold text-[var(--color-primary)] underline underline-offset-4 transition-colors hover:bg-[var(--color-surface-hover)]"
    >
      {t("readiness.pendingReview", { count: pendingReviewCount })}
    </Button>
  ) : null;
}

type SubmitProps = Pick<
  LeadCompletionActionContract,
  "onSubmit" | "submitDisabled" | "submitDisabledReason"
> & {
  readonly review?: boolean;
  readonly reasonId: string;
  readonly submitRef: RefObject<HTMLButtonElement | null>;
};

function DisabledReason({ id, reason }: { readonly id: string; readonly reason: string }) {
  return (
    <p
      id={id}
      data-testid="lead-completion-disabled-reason"
      className="w-full min-w-0 break-words text-sm text-[var(--color-muted-foreground)] md:max-w-[52ch] md:text-right"
    >
      {reason}
    </p>
  );
}

function SubmitWithReason({
  onSubmit,
  submitDisabled,
  submitDisabledReason,
  reasonId,
  submitRef,
  review,
}: SubmitProps) {
  const t = useTranslations("leadHeader");
  const reason = submitDisabled ? submitDisabledReason : undefined;
  return (
    <>
      <Button
        ref={submitRef}
        type="button"
        onClick={onSubmit}
        disabled={submitDisabled}
        data-testid="lead-completion-submit"
        className={LEAD_SUBMIT_CLASS}
        reserveLabels={[t("header.nextReview"), t("header.whatToFix"), t("header.submit")]}
        aria-describedby={reason ? reasonId : undefined}
      >
        {t(review ? "header.nextReview" : "header.submit")}
      </Button>
      {reason ? <DisabledReason id={reasonId} reason={reason} /> : null}
    </>
  );
}

// A hidden retry button hands focus to submit, or to the group while submit is disabled.
function useSubmitFocus() {
  const submitRef = useRef<HTMLButtonElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const focusSubmit = useCallback(() => {
    const target = submitRef.current;
    if (target && !target.disabled) target.focus();
    else groupRef.current?.focus();
  }, []);
  return { submitRef, groupRef, focusSubmit };
}

export function LeadCompletionActions({
  autosave,
  saveDisabled = false,
  label,
  ...actions
}: LeadCompletionActionsProps): JSX.Element {
  const reasonId = useId();
  const { submitRef, groupRef, focusSubmit } = useSubmitFocus();
  return (
    <div
      ref={groupRef}
      tabIndex={-1}
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center justify-end gap-2 [&_button]:min-h-[var(--touch-target-min)] max-md:[&_button]:min-w-[var(--touch-target-min)]"
    >
      <SaveNowButton
        autosave={autosave}
        retryOnly
        disabled={saveDisabled}
        onFocusedRetryHidden={focusSubmit}
      />
      <PendingReviewButton {...actions} reasonId={reasonId} />
      <SubmitWithReason {...actions} reasonId={reasonId} submitRef={submitRef} />
    </div>
  );
}
