"use client";

import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import type { ReviewVerdict, SectionReviewView } from "@weeklyreport/shared";
import { reviewVerdictInputSchema } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useRef, useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidateReview } from "../../../../shared/lib/query/cache-keys";
import { useIsOnline } from "../../../../shared/lib/query/use-is-online";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { OfflineActionStatus } from "../../../../shared/ui/forms/offline-action-status";
import { resolveBadge, type VerdictBadge, verdictToastMessage } from "../../model/verdict-badge";
import { RequestChangesDialog } from "../request-changes-dialog";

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

const APPROVE_BUTTON_CLASSNAME =
  "btn-press inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-input)] bg-transparent px-2.5 py-0.5 text-compact font-semibold text-[var(--color-success-foreground)] transition-colors hover:border-[var(--color-success)]";

const REQUEST_CHANGES_BUTTON_CLASSNAME =
  "btn-press inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-input)] bg-transparent px-2.5 py-0.5 text-compact font-semibold text-[var(--color-destructive)] transition-colors hover:border-[var(--color-destructive)]";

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

interface VerdictButtonProps {
  readonly subjectName: string | undefined;
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

function ApproveButton({ subjectName, pending, disabled, onPress }: VerdictButtonProps) {
  const t = useTranslations("leadRecords");
  const common = useTranslations("common");
  const isOnline = useIsOnline();
  const waitingForConnection = pending && !isOnline;
  const pendingLabel = waitingForConnection
    ? common("confirmation.offlinePending")
    : t("review.verdict.saving");
  const approveLabel = pending ? pendingLabel : t("review.verdict.approve");
  return (
    <Button
      variant="bare"
      type="button"
      data-interaction-effect="mutation-required"
      className={APPROVE_BUTTON_CLASSNAME}
      onClick={() => {
        if (!disabled) onPress();
      }}
      aria-disabled={disabled}
      aria-label={waitingForConnection ? undefined : approveAriaLabel(subjectName, pending, t)}
      aria-busy={pending}
    >
      {approveLabel}
    </Button>
  );
}

function RequestChangesButton({ subjectName, pending, disabled, onPress }: VerdictButtonProps) {
  const t = useTranslations("leadRecords");
  return (
    <Button
      variant="bare"
      type="button"
      data-interaction-effect="mutation-required"
      className={REQUEST_CHANGES_BUTTON_CLASSNAME}
      onClick={() => {
        if (!disabled) onPress();
      }}
      aria-disabled={disabled}
      aria-label={
        subjectName ? t("review.verdict.requestChangesAria", { name: subjectName }) : undefined
      }
      aria-busy={pending}
    >
      {t("review.verdict.requestChanges")}
    </Button>
  );
}

interface VerdictActionsProps {
  readonly subjectName: string | undefined;
  // Pending drives the "Saving…" copy; disabled also covers an open reason
  // dialog, which owns the next verdict write even before it is pending.
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly onApprove: () => void;
  readonly onRequestChanges: () => void;
}

function VerdictActions({
  subjectName,
  pending,
  disabled,
  onApprove,
  onRequestChanges,
}: VerdictActionsProps) {
  return (
    <>
      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
        <ApproveButton
          subjectName={subjectName}
          pending={pending}
          disabled={disabled}
          onPress={onApprove}
        />
        <RequestChangesButton
          subjectName={subjectName}
          pending={pending}
          disabled={disabled}
          onPress={onRequestChanges}
        />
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

interface VerdictResult {
  readonly unsubmitted: boolean;
  readonly verdict: ReviewVerdict;
}

function useVerdictRecorded(onMutated: () => void, dialogOpen: boolean) {
  const t = useTranslations("leadRecords");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [control, setControl] = useState<HTMLDivElement | null>(null);
  const onRecorded = (result: VerdictResult) => {
    if (result.unsubmitted) recoverUnsubmittedFocus(control, dialogOpen);
    toast.success(verdictToastMessage(result, t));
    invalidateReview(qc, trpc);
    onMutated();
  };
  return { setControl, onRecorded };
}

interface ApproveVerdictArgs {
  readonly reportSectionId: string;
  readonly version: number;
  readonly pending: boolean;
  readonly onRecorded: (result: VerdictResult) => void;
}

function useApproveVerdict({ reportSectionId, version, pending, onRecorded }: ApproveVerdictArgs) {
  const errors = useTranslations("leadErrors");
  const trpc = useTRPC();
  // Two keypresses can land before React re-renders the pending state, so the
  // guard must flip synchronously; each would otherwise write a verdict.
  const approveInFlight = useRef(false);
  const verdictMut = useMutation(
    trpc.review.verdict.mutationOptions({
      onSuccess: onRecorded,
      onError: (err: unknown) => {
        toast.error(mutationErrorMessage(err, errors("verdict.failed")));
      },
    }),
  );
  return () => {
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
  };
}

function useSectionVerdict(props: SectionVerdictControlProps) {
  const { reportSectionId, canReview, onMutated } = props;
  const pending = useSectionVerdictPending(reportSectionId);
  const [requestingChanges, setRequestingChanges] = useState(false);
  if (!canReview && requestingChanges) setRequestingChanges(false);
  const { setControl, onRecorded } = useVerdictRecorded(onMutated, requestingChanges);
  return { pending, requestingChanges, setRequestingChanges, setControl, onRecorded };
}

interface VerdictReviewControlsProps {
  readonly section: SectionVerdictControlProps;
  readonly state: Omit<ReturnType<typeof useSectionVerdict>, "setControl">;
  readonly onApprove: () => void;
}

function VerdictReviewControls({ section, state, onApprove }: VerdictReviewControlsProps) {
  const { reportSectionId, version, canReview, subjectName } = section;
  return (
    <>
      {canReview ? (
        <VerdictActions
          subjectName={subjectName}
          pending={state.pending}
          disabled={state.pending || state.requestingChanges}
          onApprove={onApprove}
          onRequestChanges={() => {
            state.setRequestingChanges(true);
          }}
        />
      ) : null}
      {state.requestingChanges && canReview ? (
        <RequestChangesDialog
          reportSectionId={reportSectionId}
          version={version}
          subjectName={subjectName}
          onClose={() => {
            state.setRequestingChanges(false);
          }}
          onRequested={state.onRecorded}
        />
      ) : null}
    </>
  );
}

// Verdict badge + Approve/Request-changes for one section. Reflects server
// unsubmit; never mutates status or offers publish/lock (viewer-reviewer only).
export function SectionVerdictControl(props: SectionVerdictControlProps): JSX.Element {
  // ReviewVerdictBand renders this control only for submitted sections.
  const badge = resolveBadge(props.reviews, useAppLocale(), "submitted");
  const { setControl, ...state } = useSectionVerdict(props);
  const approve = useApproveVerdict({
    reportSectionId: props.reportSectionId,
    version: props.version,
    pending: state.pending,
    onRecorded: state.onRecorded,
  });
  return (
    <div
      ref={setControl}
      className="flex min-w-0 flex-col items-start gap-2 sm:flex-row sm:items-center"
    >
      <VerdictBadgeLabel badge={badge} />
      <VerdictReviewControls section={props} state={state} onApprove={approve} />
    </div>
  );
}
