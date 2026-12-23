"use client";

import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import type { ReviewVerdict, SectionReviewView } from "@weeklyreport/shared";
import { reviewVerdictInputSchema } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useRef, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateReview } from "../../../../shared/lib/query/cache-keys";
import { useIsOnline } from "../../../../shared/lib/query/use-is-online";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { OfflineActionStatus } from "../../../../shared/ui/forms/offline-action-status";
import { RequestChangesDialog } from "../request-changes-dialog";

type VerdictBadge =
  | { kind: "changes"; label: string }
  | { kind: "approved"; label: string }
  | { kind: "awaiting"; label: string }
  | { kind: "none"; label: string };

// isCurrent is server-derived — a stale post-resubmit verdict reads "Awaiting
// review". Current changes_requested outranks approved (blocking signal wins).
export function resolveBadge(
  reviews: readonly SectionReviewView[],
  locale: AppLocale = "en",
): VerdictBadge {
  const t = createTranslatorFor(locale, "leadRecords");
  const current = reviews.filter((review) => review.isCurrent);
  if (current.some((review) => review.verdict === "changes_requested")) {
    return { kind: "changes", label: t("review.verdict.changes") };
  }
  if (current.some((review) => review.verdict === "approved")) {
    return { kind: "approved", label: t("review.verdict.approved") };
  }
  if (reviews.length > 0) {
    return { kind: "awaiting", label: t("review.verdict.awaiting") };
  }
  return { kind: "none", label: t("review.verdict.none") };
}

const BADGE_STYLE: Record<VerdictBadge["kind"], { bg: string; fg: string }> = {
  changes: {
    bg: "var(--color-status-blocked-bg)",
    fg: "var(--color-destructive)",
  },
  approved: {
    bg: "var(--color-success)",
    fg: "var(--color-success-foreground)",
  },
  awaiting: {
    bg: "var(--color-status-in-progress-bg)",
    fg: "var(--color-status-in-progress-fg)",
  },
  none: { bg: "var(--color-muted)", fg: "var(--color-muted-foreground)" },
};

function VerdictBadgeLabel({ badge }: { readonly badge: VerdictBadge }) {
  return (
    <Badge
      tone="plain"
      className="whitespace-nowrap"
      style={{
        background: BADGE_STYLE[badge.kind].bg,
        color: BADGE_STYLE[badge.kind].fg,
      }}
    >
      {badge.label}
    </Badge>
  );
}

// A changes-requested verdict that unsubmitted the section outranks the plain
// verdict copy — the lead getting the section back is the newsworthy part.
function verdictToastMessage(
  result: { unsubmitted: boolean; verdict: ReviewVerdict },
  t: AppTranslator<"leadRecords">,
): string {
  if (result.unsubmitted) {
    return t("review.verdict.toastUnsubmitted");
  }
  return result.verdict === "approved"
    ? t("review.verdict.toastApproved")
    : t("review.verdict.toastChanges");
}

const APPROVE_BUTTON_CLASSNAME =
  "btn-press inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-2.5 py-0.5 text-compact font-semibold text-[var(--color-success-foreground)] transition-colors hover:border-[var(--color-success)]";

const REQUEST_CHANGES_BUTTON_CLASSNAME =
  "btn-press inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-2.5 py-0.5 text-compact font-semibold text-[var(--color-destructive)] transition-colors hover:border-[var(--color-destructive)]";

// Lists of leads repeat these buttons; the lead's name keeps each one unique
// for assistive tech while the visible text stays short. aria-disabled keeps
// the button focusable while pending; the click guard also covers a reason
// dialog that owns the next verdict write even before it is pending.
function approveAriaLabel(
  subjectName: string | undefined,
  pending: boolean,
  t: AppTranslator<"leadRecords">,
): string | undefined {
  if (!subjectName) return undefined;
  return pending
    ? t("review.verdict.savingVerdictAria", { name: subjectName })
    : t("review.verdict.approveAria", { name: subjectName });
}

function VerdictActions({
  subjectName,
  pending,
  disabled,
  onApprove,
  onRequestChanges,
}: {
  readonly subjectName: string | undefined;
  // Pending drives the "Saving…" copy; disabled also covers an open reason
  // dialog, which owns the next verdict write even before it is pending.
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly onApprove: () => void;
  readonly onRequestChanges: () => void;
}) {
  const t = useTranslations("leadRecords");
  const common = useTranslations("common");
  const isOnline = useIsOnline();
  const waitingForConnection = pending && !isOnline;
  const pendingLabel = waitingForConnection
    ? common("confirmation.offlinePending")
    : t("review.verdict.saving");
  const approveLabel = pending ? pendingLabel : t("review.verdict.approve");
  return (
    <>
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Button
          variant="bare"
          type="button"
          data-interaction-effect="mutation-required"
          className={APPROVE_BUTTON_CLASSNAME}
          onClick={() => {
            if (!disabled) onApprove();
          }}
          aria-disabled={disabled}
          aria-label={waitingForConnection ? undefined : approveAriaLabel(subjectName, pending, t)}
          aria-busy={pending}
        >
          {approveLabel}
        </Button>
        <Button
          variant="bare"
          type="button"
          data-interaction-effect="mutation-required"
          className={REQUEST_CHANGES_BUTTON_CLASSNAME}
          onClick={() => {
            if (!disabled) onRequestChanges();
          }}
          aria-disabled={disabled}
          aria-label={
            subjectName ? t("review.verdict.requestChangesAria", { name: subjectName }) : undefined
          }
          aria-busy={pending}
        >
          {t("review.verdict.requestChanges")}
        </Button>
      </span>
      <OfflineActionStatus pending={pending} />
    </>
  );
}

interface SectionVerdictControlProps {
  readonly reportSectionId: string;
  readonly version: number;
  readonly reviews: readonly SectionReviewView[];
  readonly canReview: boolean;
  /** Section owner; names the verdict buttons and the reason dialog. */
  readonly subjectName?: string | undefined;
  readonly onMutated: () => void;
}

function useSectionVerdictPending(reportSectionId: string) {
  const pendingVerdicts = useMutationState({
    filters: {
      status: "pending",
      predicate: (mutation) => {
        const command = reviewVerdictInputSchema.safeParse(mutation.state.variables);
        return command.success && command.data.reportSectionId === reportSectionId;
      },
    },
    select: (mutation) => mutation.state.status,
  });
  return pendingVerdicts.length > 0;
}

function recoverUnsubmittedFocus(control: HTMLElement | null, dialogOpen: boolean) {
  const active = document.activeElement;
  const ownsFocus =
    control?.contains(active) === true ||
    (dialogOpen && active instanceof Element && active.closest('[role="dialog"]'));
  if (!ownsFocus) return;
  const author = control?.closest<HTMLElement>('[id^="report-lead-"]');
  const sections = control?.closest<HTMLElement>('[aria-label="Report sections"]');
  const verdict = control?.closest<HTMLElement>("[data-section-verdict]");
  window.setTimeout(() => {
    if (
      document.activeElement !== document.body &&
      verdict?.isSameNode(document.activeElement) !== true
    )
      return;
    (author?.isConnected ? author : sections)?.focus({ preventScroll: true });
  }, 0);
}

// Verdict badge + Approve/Request-changes for one section. Reflects server
// unsubmit; never mutates status or offers publish/lock (viewer-reviewer only).
export function SectionVerdictControl({
  reportSectionId,
  version,
  reviews,
  canReview,
  subjectName,
  onMutated,
}: SectionVerdictControlProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const errors = useTranslations("leadErrors");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const badge = resolveBadge(reviews, locale);
  const pending = useSectionVerdictPending(reportSectionId);
  const [control, setControl] = useState<HTMLDivElement | null>(null);

  const [requestingChanges, setRequestingChanges] = useState(false);
  if (!canReview && requestingChanges) setRequestingChanges(false);

  const onVerdictRecorded = (result: { unsubmitted: boolean; verdict: ReviewVerdict }) => {
    if (result.unsubmitted) recoverUnsubmittedFocus(control, requestingChanges);
    toast.success(verdictToastMessage(result, t));
    invalidateReview(qc, trpc);
    onMutated();
  };

  // Two keypresses can land before React re-renders the pending state, so the
  // guard must flip synchronously; each would otherwise write a verdict.
  const approveInFlight = useRef(false);
  const verdictMut = useMutation(
    trpc.review.verdict.mutationOptions({
      onSuccess: onVerdictRecorded,
      onError: (err: unknown) => {
        toast.error(mutationErrorMessage(err, errors("verdict.failed")));
      },
    }),
  );

  return (
    <div
      ref={setControl}
      className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center"
    >
      <VerdictBadgeLabel badge={badge} />
      {canReview ? (
        <VerdictActions
          subjectName={subjectName}
          pending={pending}
          disabled={pending || requestingChanges}
          onApprove={() => {
            if (pending || approveInFlight.current) return;
            approveInFlight.current = true;
            verdictMut.mutate(
              { reportSectionId, verdict: "approved", version },
              {
                onSettled: () => {
                  approveInFlight.current = false;
                },
              },
            );
          }}
          onRequestChanges={() => setRequestingChanges(true)}
        />
      ) : null}
      {requestingChanges && canReview ? (
        <RequestChangesDialog
          reportSectionId={reportSectionId}
          version={version}
          subjectName={subjectName}
          onClose={() => setRequestingChanges(false)}
          onRequested={onVerdictRecorded}
        />
      ) : null}
    </div>
  );
}
