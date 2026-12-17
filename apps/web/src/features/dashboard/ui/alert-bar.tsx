"use client";

import { useMutation } from "@tanstack/react-query";
import type { ReminderDispatchResult } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { toastMutationError } from "../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { IfRole } from "../../../shared/ui/auth-runtime/if-role";
import { ADMIN_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";

interface AlertBarProps {
  readonly pendingLeads: readonly string[];
  readonly reportId: string;
  readonly ruleId: string | null;
}

function AlertIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 flex-shrink-0"
      style={{ color: "var(--color-brand-gold)" }}
      stroke="currentColor"
      fill="none"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function formatDispatchExtras(
  alreadyRequested: number,
  skipped: number,
  t: AppTranslator<"headDashboard">,
): string {
  const extras = [
    alreadyRequested > 0 ? t("alert.extraAlready", { count: alreadyRequested }) : null,
    skipped > 0 ? t("alert.extraSkipped", { count: skipped }) : null,
  ].filter((extra): extra is string => extra !== null);
  return extras.length > 0 ? t("alert.extrasWrap", { items: extras.join(", ") }) : "";
}

function toastDispatchOutcome(
  { queued, alreadyRequested, failed, skipped, reason }: ReminderDispatchResult,
  t: AppTranslator<"headDashboard">,
): void {
  if (reason === "no-active-rule") {
    toast.info(t("alert.noActiveRule"));
    return;
  }
  if (failed > 0) {
    toast.error(
      t("alert.dispatchFailed", {
        queued,
        failed,
        extras: formatDispatchExtras(alreadyRequested, skipped, t),
      }),
    );
    return;
  }
  if (queued === 0 && alreadyRequested === 0 && skipped === 0) {
    toast.info(t("alert.noPending"));
    return;
  }
  if (queued === 0 && alreadyRequested > 0) {
    toast.info(
      t("alert.dispatchAlready", {
        count: alreadyRequested,
        extras: formatDispatchExtras(0, skipped, t),
      }),
    );
    return;
  }
  if (queued === 0) {
    toast.info(t("alert.dispatchSkipped", { count: skipped }));
    return;
  }
  toast.success(
    t("alert.dispatchQueued", {
      count: queued,
      extras: formatDispatchExtras(alreadyRequested, skipped, t),
    }),
  );
}

function ConfigureRemindersLink() {
  const t = useTranslations("headDashboard");
  return (
    <IfRole
      forRole="admin"
      loadingFallback={
        <span role="status" className="text-xs text-[var(--color-muted-foreground)]">
          {t("alert.checkingSettings")}
        </span>
      }
    >
      <Link
        href={`${ADMIN_ROUTE}?tab=reminders`}
        className="text-xs font-semibold text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
      >
        {t("alert.configureReminders")}
      </Link>
    </IfRole>
  );
}

export function AlertBar({ pendingLeads, reportId, ruleId }: AlertBarProps): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const dispatchMut = useMutation(
    trpc.reminders.dispatchPending.mutationOptions({
      onSuccess: (result) => toastDispatchOutcome(result, t),
      onError: toastMutationError(t("alert.sendFailed")),
    }),
  );

  if (pendingLeads.length === 0) return null;

  return (
    <div
      // No token exists for the amber alert surface: `--color-warning` is the
      // border accent and is too saturated as a fill. The two-part shadow is the
      // dashboard card elevation shared with kpi-cards and reopen-requests-card.
      className="flex items-center gap-3 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-status-at-risk-bg)] p-3 shadow-[var(--shadow-card-elevated)]"
      style={{ borderLeft: "3px solid var(--color-warning)" }}
    >
      <AlertIcon />
      <div className="flex flex-1 flex-col gap-1 text-sm">
        <span>
          <strong>{pendingLeads.length}</strong>{" "}
          {t("alert.notStarted", { count: pendingLeads.length })}
        </span>
      </div>
      <button
        type="button"
        onClick={() => {
          if (ruleId) dispatchMut.mutate({ reportId, ruleId });
        }}
        disabled={dispatchMut.isPending || ruleId === null}
        aria-busy={dispatchMut.isPending}
        className="btn-press ml-auto inline-flex min-h-[36px] items-center rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)] px-3.5 py-1.5 font-[family-name:var(--font-sans)] text-[13px] font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        title={ruleId ? undefined : t("alert.ruleRequired")}
      >
        {dispatchMut.isPending ? t("alert.requesting") : t("alert.sendReminder")}
      </button>
      {!ruleId && <ConfigureRemindersLink />}
    </div>
  );
}
