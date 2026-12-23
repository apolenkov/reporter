"use client";

import { useMutation } from "@tanstack/react-query";
import type { ReminderDispatchResult } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import Link from "next/link";
import type { JSX } from "react";
import { toast } from "sonner";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { toastMutationError } from "../../../shared/lib/errors/mutation-error-message";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { IfRole } from "../../../shared/ui/auth-runtime/if-role";
import { ADMIN_ROUTE } from "../../../shared/ui/navigation/nav-links/nav-links";
import { ReasonTooltip } from "../../../shared/ui/report-shell/reason-tooltip";

interface AlertBarProps {
  readonly pendingLeads: readonly string[];
  readonly reportId: string;
  readonly ruleId: string | null;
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
        <span role="status" className="text-compact text-[var(--color-muted-foreground)]">
          {t("alert.checkingSettings")}
        </span>
      }
    >
      <Link
        href={`${ADMIN_ROUTE}?tab=reminders`}
        className="text-compact font-semibold text-[var(--color-brand-accent)] underline-offset-4 hover:underline"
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
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--color-border-subtle)] py-1.5 text-sm">
      <span className="flex-1">
        <strong>{pendingLeads.length}</strong>{" "}
        {t("alert.notStarted", { count: pendingLeads.length })}
      </span>
      <TooltipProvider>
        <ReasonTooltip reason={ruleId ? undefined : t("alert.ruleRequired")}>
          <Button
            type="button"
            variant="bare"
            className="ml-auto inline-flex min-h-[var(--touch-target-min)] items-center gap-2 font-semibold text-[var(--color-brand-accent)]"
            onClick={() => {
              if (ruleId) dispatchMut.mutate({ reportId, ruleId });
            }}
            busy={dispatchMut.isPending}
            aria-disabled={ruleId === null}
          >
            {dispatchMut.isPending ? t("alert.requesting") : t("alert.sendReminder")}
          </Button>
        </ReasonTooltip>
      </TooltipProvider>
      {!ruleId && <ConfigureRemindersLink />}
    </div>
  );
}
