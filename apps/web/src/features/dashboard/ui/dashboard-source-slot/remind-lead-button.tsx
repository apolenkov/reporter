"use client";

import { useMutation } from "@tanstack/react-query";
import type { ReminderDispatchResult } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Bell, Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

interface RemindLeadButtonProps {
  readonly reportId: string;
  readonly ruleId: string;
  readonly leadId: string;
  readonly leadName: string;
  readonly onMutated: () => void;
  // In the row the button reads as the other rows' links; under the arrow it matches the actions there.
  readonly inDetail?: boolean | undefined;
}

const NO_SECTION_CONFIRM_STATE = "no-section";
const NO_RULE_CONFIRM_STATE = "no-rule";

type ConfirmState =
  | "idle"
  | "queued"
  | "already"
  | "skipped"
  | typeof NO_SECTION_CONFIRM_STATE
  | typeof NO_RULE_CONFIRM_STATE
  | "error";

const CONFIRM_HOLD_MS = 2400;

// Confirmation feedback owns the label while it holds; `null` hands the label
// back to the busy/idle pair.
function confirmLabel(
  confirm: ConfirmState,
  t: AppTranslator<"headDashboard">,
  tc: AppTranslator<"common">,
): string | null {
  switch (confirm) {
    case "idle":
      return null;
    case "queued":
      return t("remind.queued");
    case "already":
      return t("remind.already");
    case "skipped":
      return t("remind.skipped");
    case NO_SECTION_CONFIRM_STATE:
      return t("remind.noSection");
    case NO_RULE_CONFIRM_STATE:
      return t("remind.noRule");
    case "error":
      return tc("actions.retry");
  }
}

// aria-live surfaces request/error transitions to assistive tech without
// duplicating the button label (sr-only sibling avoids visual noise).
function confirmLiveMessage(
  confirm: ConfirmState,
  name: string,
  t: AppTranslator<"headDashboard">,
): string {
  switch (confirm) {
    case "idle":
      return "";
    case "queued":
      return t("remind.liveQueued", { name });
    case "already":
      return t("remind.liveAlready", { name });
    case "skipped":
      return t("remind.liveSkipped", { name });
    case NO_SECTION_CONFIRM_STATE:
      return t("remind.liveNoSection", { name });
    case NO_RULE_CONFIRM_STATE:
      return t("remind.liveNoRule", { name });
    case "error":
      return t("remind.liveError", { name });
  }
}

// States where re-sending is pointless or would duplicate: the button locks.
const SETTLED_CONFIRM_STATES: ReadonlySet<ConfirmState> = new Set<ConfirmState>([
  "queued",
  "already",
  "skipped",
  NO_SECTION_CONFIRM_STATE,
  NO_RULE_CONFIRM_STATE,
]);

// Only accepted or deduplicated requests earn the check glyph.
const CHECKED_CONFIRM_STATES: ReadonlySet<ConfirmState> = new Set<ConfirmState>([
  "queued",
  "already",
]);

function refusedState(reason: ReminderDispatchResult["reason"]): ConfirmState | null {
  if (reason === "no-matching-section") return NO_SECTION_CONFIRM_STATE;
  // The ruleId this button holds no longer resolves: retrying cannot succeed,
  // so this is a terminal state like no-section, not a transient error.
  if (reason === "no-active-rule") return NO_RULE_CONFIRM_STATE;
  return null;
}

const confirmStateFromDispatch = (result: ReminderDispatchResult): ConfirmState => {
  const refused = refusedState(result.reason);
  if (refused !== null) return refused;
  if (result.failed > 0) return "error";
  if (result.queued > 0) return "queued";
  if (result.alreadyRequested > 0) return "already";
  if (result.skipped > 0) return "skipped";
  return "error";
};

interface RemindLeadState {
  readonly confirm: ConfirmState;
  readonly busy: boolean;
  readonly send: () => void;
}

function cancelConfirmReset(timer: number | null): null {
  if (timer !== null) window.clearTimeout(timer);
  return null;
}

function useHeldConfirm() {
  const [confirm, setConfirm] = useState<ConfirmState>("idle");
  const locked = useRef(false);
  const timerRef = useRef<number | null>(null);
  const begin = () => {
    if (locked.current) return false;
    timerRef.current = cancelConfirmReset(timerRef.current);
    locked.current = true;
    return true;
  };
  const settle = (next: ConfirmState) => {
    locked.current = SETTLED_CONFIRM_STATES.has(next);
    setConfirm(next);
    timerRef.current = cancelConfirmReset(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      locked.current = false;
      setConfirm("idle");
      timerRef.current = null;
    }, CONFIRM_HOLD_MS);
  };
  useEffect(
    () => () => {
      timerRef.current = cancelConfirmReset(timerRef.current);
    },
    [],
  );
  return { confirm, begin, settle };
}

type RemindRequest = Pick<RemindLeadButtonProps, "reportId" | "ruleId" | "leadId" | "onMutated">;

// Client never sees lead emails — backend resolves rule, recipient, and dedupe.
function useRemindLead(request: RemindRequest): RemindLeadState {
  const { reportId, ruleId, leadId, onMutated } = request;
  const trpc = useTRPC();
  const { confirm, begin, settle } = useHeldConfirm();
  const mutation = useMutation(trpc.reminders.dispatchPending.mutationOptions());

  return {
    confirm,
    busy: mutation.isPending,
    send: () => {
      if (!begin()) return;
      mutation.mutate(
        { reportId, ruleId, leadId },
        {
          onSuccess: (result) => {
            settle(confirmStateFromDispatch(result));
            onMutated();
          },
          onError: () => {
            settle("error");
          },
        },
      );
    },
  };
}

// The button size sets the glyph size.
function ConfirmIcon({ confirm }: { readonly confirm: ConfirmState }): React.JSX.Element {
  if (CHECKED_CONFIRM_STATES.has(confirm)) {
    return <Check strokeWidth={2.5} aria-hidden="true" />;
  }
  return <Bell strokeWidth={2} aria-hidden="true" />;
}

interface RemindTriggerProps {
  readonly state: RemindLeadState;
  readonly inDetail: boolean;
  readonly label: string;
  readonly accessibleName: string;
}

function RemindTrigger({ state, inDetail, label, accessibleName }: RemindTriggerProps) {
  const t = useTranslations("headDashboard");
  return (
    <Button
      type="button"
      variant={inDetail ? "outline" : "link"}
      size="touch"
      className={
        inDetail ? "rounded-[var(--radius)]" : "justify-start px-0 text-left text-brand-accent"
      }
      onClick={state.send}
      busy={state.busy}
      reserveLabels={[t("remind.requesting"), t("remind.remind")]}
      disabled={SETTLED_CONFIRM_STATES.has(state.confirm)}
      // WCAG 2.5.3: the accessible name must start with the visible label.
      aria-label={accessibleName}
      data-testid="remind-lead-button"
    >
      {inDetail && !state.busy ? <ConfirmIcon confirm={state.confirm} /> : null}
      <span>{label}</span>
    </Button>
  );
}

export function RemindLeadButton({
  reportId,
  ruleId,
  leadId,
  leadName,
  onMutated,
  inDetail = false,
}: RemindLeadButtonProps): React.JSX.Element {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const state = useRemindLead({ reportId, ruleId, leadId, onMutated });
  const label =
    confirmLabel(state.confirm, t, tc) ??
    (state.busy ? t("remind.requesting") : t("remind.remind"));
  const liveMessage = confirmLiveMessage(state.confirm, leadName, t);

  return (
    <>
      <RemindTrigger
        state={state}
        inDetail={inDetail}
        label={label}
        accessibleName={t("remind.labelFor", { label, name: leadName })}
      />
      <span aria-live="polite" className="sr-only">
        {liveMessage}
      </span>
    </>
  );
}
