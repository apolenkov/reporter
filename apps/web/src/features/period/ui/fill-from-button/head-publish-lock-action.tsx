"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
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
    <div className="flex flex-wrap items-center gap-2">
      <span role="alert" className="text-compact text-[var(--color-destructive)]">
        {t("fillFrom.publishLoadFailed")}
      </span>
      <Button
        type="button"
        variant="destructive-outline"
        size="sm"
        aria-label={isRetrying ? undefined : t("fillFrom.retryLoadPublish")}
        busy={isRetrying}
        onClick={onRetry}
      >
        {!isRetrying && <RefreshCw aria-hidden="true" />}
        {isRetrying ? t("fillFrom.retrying") : t("fillFrom.retryPublish")}
      </Button>
    </div>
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

interface LoadedPublishLockProps {
  readonly data: Exclude<Parameters<typeof mapWeeklyReport>[0], { status: "no-period" }>;
  readonly mutations: ReturnType<typeof usePeriodReportMutations>;
}

function LoadedPublishLock({ data, mutations }: LoadedPublishLockProps) {
  const locale = useAppLocale();
  const view = mapWeeklyReport(data, locale);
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
      readiness={data.publicationReadiness}
      omittedRecordsNote={publishOmissionNote(data.publicationOmissions, locale)}
    />
  );
}

export function HeadPublishLockAction({
  reportId,
}: HeadPublishLockActionProps): JSX.Element | null {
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

  return <LoadedPublishLock data={weeklyQ.data} mutations={mutations} />;
}
