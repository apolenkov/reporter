"use client";

import { DEFAULT_ORGANIZATION_IDENTITY } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../i18n/provider";
import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { mutationFailure } from "../../../shared/lib/errors/mutation-error-message";
import { useDashboardViewState } from "../../../shared/lib/navigation/dashboard-view-state";
import { NoPeriodState } from "../../../shared/ui/feedback/page-state/report-states";
import { DashboardContent, type DashboardContentProps } from "./dashboard-content";
import { useDashboardData } from "./reopen-requests-card/use-dashboard-data";

function DashboardContentWithAddress(props: DashboardContentProps): JSX.Element {
  const view = useDashboardViewState();
  return (
    <DashboardContent
      {...props}
      queueFilter={view.queueFilter}
      queueHref={view.queueHref}
      risksExpanded={view.risksExpanded}
      risksHref={view.risksHref}
      onRisksExpandedChange={view.setRisksExpanded}
    />
  );
}

export function DashboardPage(): JSX.Element {
  const t = useTranslations("headDashboard");
  const session = useContext(SessionContext);
  const data = useDashboardData();
  if (data.weeklyQ.data?.status === "no-period") {
    return <NoPeriodState />;
  }

  return (
    <DashboardContentWithAddress
      organizationName={session?.organization?.fullName ?? DEFAULT_ORGANIZATION_IDENTITY.fullName}
      review={data.reviewQ.data}
      reviewState={{
        error: data.reviewQ.error,
        isError: data.reviewQ.isError,
        isFetching: data.reviewQ.isFetching,
        updatedAt: data.reviewQ.dataUpdatedAt,
        ...data.reviewRecovery,
      }}
      activity={data.activityQ.data}
      activityState={{
        error: data.activityQ.error,
        isError: data.activityQ.isError,
        isFetching: data.activityQ.isFetching,
        updatedAt: data.activityQ.dataUpdatedAt,
        ...data.activityRecovery,
      }}
      weeklyReport={data.weeklyQ.data}
      weeklyState={{
        error: data.weeklyQ.error,
        isError: data.weeklyQ.isError,
        isFetching: data.weeklyQ.isFetching,
        updatedAt: data.weeklyQ.dataUpdatedAt,
        ...data.weeklyRecovery,
      }}
      revokeAllPending={data.revokeAllMutation.isPending}
      revokeAllFailure={mutationFailure(data.revokeAllMutation.error, t("actions.revokeAllFailed"))}
      onRevokeAll={(reportId, onSuccess) =>
        data.revokeAllMutation.mutate({ reportId }, { onSuccess })
      }
      onClearRevokeAllFailure={data.revokeAllMutation.reset}
      onRefreshDashboard={() => void data.refreshDashboardData()}
    />
  );
}
