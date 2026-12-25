"use client";

import { useQuery } from "@tanstack/react-query";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { type ComponentProps, type JSX, useContext } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import { publishOmissionNote } from "../../../../shared/lib/format/record-omission-text";
import { useReportRefresh } from "../../../../shared/lib/query/use-report-refresh";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { mapWeeklyReport } from "../../../report-sections";
import { usePeriodReportMutations } from "../../model/use-lead-form-fill-from/use-period-report-mutations";
import { PublishLockButton } from "../periods-tab/publish-lock-button";

interface HeadPublishLockActionProps {
  readonly reportId: string;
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
  readonly refreshRequired: ComponentProps<typeof PublishLockButton>["refreshRequired"];
}

function useRefreshRequired(query: { readonly isError: boolean; readonly isFetching: boolean }) {
  const refreshReport = useReportRefresh();
  return query.isError ? { retrying: query.isFetching, onRetry: refreshReport } : undefined;
}

function LoadedPublishLock({ data, mutations, refreshRequired }: LoadedPublishLockProps) {
  const locale = useAppLocale();
  const view = mapWeeklyReport(data, locale);
  const { reportId: periodReportId, periodStatus, weekLabel, dateRange } = view.period;

  return (
    <PublishLockButton
      pendingCount={Math.max(0, view.totalLeads - view.submissionCount)}
      totalLeads={view.totalLeads}
      periodStatus={periodStatus}
      periodLabel={joinPeriodLabel(weekLabel, dateRange, locale)}
      onPublish={(onSuccess) => {
        mutations.publish(periodReportId, onSuccess);
      }}
      onReopen={(onSuccess) => {
        mutations.reopen(periodReportId, onSuccess);
      }}
      isPending={mutations.isPublishOrReopenPending}
      failure={mutations.failure}
      onClearFailure={mutations.clearFailure}
      canPublish={view.submissionCount > 0}
      readiness={data.publicationReadiness}
      omittedRecordsNote={publishOmissionNote(data.publicationOmissions, locale)}
      refreshRequired={refreshRequired}
    />
  );
}

function PublishLoadError({
  query,
}: {
  readonly query: Pick<ReturnType<typeof useQuery>, "isFetching" | "refetch">;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <ErrorState
      size="compact"
      title={t("fillFrom.publishLoadFailed")}
      retryLabel={query.isFetching ? t("fillFrom.retrying") : t("fillFrom.retryLoadPublish")}
      retrying={query.isFetching}
      onRetry={() => {
        void query.refetch().catch(() => undefined);
      }}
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
  const refreshRequired = useRefreshRequired(weeklyQ);

  if (!canMutatePeriod) return null;
  // A failed reload must not take away the dialog of a publish or reopen that
  // still waits for its answer or shows a refusal.
  const hasOpenOutcome = mutations.isPublishOrReopenPending || mutations.failure !== undefined;
  // A loaded report keeps its controls after a failed refresh; the page's notice reports it.
  if (weeklyQ.isError && weeklyQ.data === undefined && !hasOpenOutcome) {
    return <PublishLoadError query={weeklyQ} />;
  }
  if (!weeklyQ.data || weeklyQ.data.status === "no-period") return null;

  return (
    <LoadedPublishLock
      data={weeklyQ.data}
      mutations={mutations}
      refreshRequired={refreshRequired}
    />
  );
}
