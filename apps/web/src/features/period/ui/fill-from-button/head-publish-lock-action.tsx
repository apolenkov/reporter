"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { type JSX, useContext } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import { publishOmissionNote } from "../../../../shared/lib/format/record-omission-text";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { mapWeeklyReport } from "../../../report-sections";
import { usePeriodReportMutations } from "../../model/use-lead-form-fill-from/use-period-report-mutations";
import { PublishLockButton } from "../periods-tab/publish-lock-button";

interface HeadPublishLockActionProps {
  readonly reportId: string;
}

function PublishStatusLoadError({
  isRetrying,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <button
      type="button"
      aria-label={t("fillFrom.retryLoadPublish")}
      className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-destructive)] bg-transparent px-4 py-1.5 text-sm font-semibold text-[var(--color-destructive)] hover:bg-[var(--color-surface-hover)] disabled:cursor-wait disabled:opacity-60"
      disabled={isRetrying}
      onClick={onRetry}
      title={t("fillFrom.publishLoadFailed")}
    >
      <RefreshCw aria-hidden="true" className="h-4 w-4" />
      {isRetrying ? t("fillFrom.retrying") : t("fillFrom.retryPublish")}
    </button>
  );
}

function useWeeklyReportForPublish(reportId: string) {
  const trpc = useTRPC();
  const query = useQuery({
    ...trpc.weeklyReport.get.queryOptions({ reportId }),
    retryOnMount: false,
  });
  useQueryErrorHandler(query, {
    component: "HeadPublishLockAction",
    context: { reportId },
    event: "period.publish_controls.load_failed",
    procedure: "weeklyReport.get",
  });
  return query;
}

export function HeadPublishLockAction({
  reportId,
}: HeadPublishLockActionProps): JSX.Element | null {
  const locale = useAppLocale();
  const sessionState = useContext(SessionContext);
  const currentRole = sessionState?.user?.role ?? null;
  const canMutatePeriod = isHeadLike(currentRole);

  const weeklyQ = useWeeklyReportForPublish(reportId);

  const mutations = usePeriodReportMutations();

  if (!canMutatePeriod) return null;
  // A failed reload must not take away the dialog of a publish or reopen that
  // still waits for its answer or shows a refusal.
  const hasOpenOutcome = mutations.isPublishOrReopenPending || mutations.failure !== undefined;
  if (weeklyQ.isError && !(weeklyQ.data && hasOpenOutcome)) {
    return (
      <PublishStatusLoadError
        isRetrying={weeklyQ.isFetching}
        onRetry={() => {
          void weeklyQ.refetch().catch(() => undefined);
        }}
      />
    );
  }
  if (!weeklyQ.data || weeklyQ.data.status === "no-period") return null;

  const view = mapWeeklyReport(weeklyQ.data, locale);
  const { reportId: periodReportId, periodStatus, weekLabel, dateRange } = view.period;

  return (
    <PublishLockButton
      pendingCount={Math.max(0, view.totalLeads - view.submissionCount)}
      totalLeads={view.totalLeads}
      periodStatus={periodStatus}
      periodLabel={joinPeriodLabel(weekLabel, dateRange, locale)}
      onPublish={(onSuccess) => mutations.publish(periodReportId, onSuccess)}
      onReopen={(onSuccess) => mutations.reopen(periodReportId, onSuccess)}
      isPending={mutations.isPublishOrReopenPending}
      failure={mutations.failure}
      onClearFailure={mutations.clearFailure}
      canPublish={view.submissionCount > 0}
      readiness={weeklyQ.data.publicationReadiness}
      omittedRecordsNote={publishOmissionNote(weeklyQ.data.publicationOmissions, locale)}
    />
  );
}
