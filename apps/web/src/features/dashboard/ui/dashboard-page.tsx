"use client";

import { DEFAULT_ORGANIZATION_IDENTITY } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useHydratedClient } from "../../../shared/hooks/browser/use-hydrated-client";
import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { mutationFailure } from "../../../shared/lib/errors/mutation-error-message";
import { useDashboardViewState } from "../../../shared/lib/navigation/dashboard-view-state";
import { NoPeriodState } from "../../../shared/ui/feedback/page-state/report-states";
import { DashboardContent, type DashboardContentProps } from "./dashboard-content";
import type { DashboardSourceState } from "./dashboard-source-slot/dashboard-source-slot";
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

type DashboardData = ReturnType<typeof useDashboardData>;

interface SourceQuery {
  readonly error: DashboardSourceState["error"];
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly dataUpdatedAt: number;
}

function sourceState(
  query: SourceQuery,
  recovery: Omit<DashboardSourceState, "error" | "isError" | "isFetching" | "updatedAt">,
): DashboardSourceState {
  return {
    error: query.error,
    isError: query.isError,
    isFetching: query.isFetching,
    updatedAt: query.dataUpdatedAt,
    ...recovery,
  };
}

function DashboardBody({
  data,
  weeklyReport,
  organizationName,
}: {
  readonly data: DashboardData;
  readonly weeklyReport: DashboardContentProps["weeklyReport"];
  readonly organizationName: string;
}) {
  const t = useTranslations("headDashboard");
  return (
    <DashboardContentWithAddress
      organizationName={organizationName}
      review={data.reviewQ.data}
      reviewState={sourceState(data.reviewQ, data.reviewRecovery)}
      activity={data.activityQ.data}
      activityState={sourceState(data.activityQ, data.activityRecovery)}
      weeklyReport={weeklyReport}
      weeklyState={sourceState(data.weeklyQ, data.weeklyRecovery)}
      revokeAllPending={data.revokeAllMutation.isPending}
      revokeAllFailure={mutationFailure(data.revokeAllMutation.error, t("actions.revokeAllFailed"))}
      onRevokeAll={(reportId, onSuccess) => {
        data.revokeAllMutation.mutate({ reportId }, { onSuccess });
      }}
      onClearRevokeAllFailure={data.revokeAllMutation.reset}
      onRefreshDashboard={() => void data.refreshDashboardData()}
    />
  );
}

export function DashboardPage(): JSX.Element {
  const session = useContext(SessionContext);
  const data = useDashboardData();
  const hydrated = useHydratedClient();
  const weeklyReport = data.weeklyQ.data;
  if (weeklyReport?.status === "no-period") {
    return <NoPeriodState />;
  }

  return (
    // The server page shows the queue before its scripts work: a press then would be lost.
    // Links work without them, so only the controls wait.
    <fieldset className="page-controls contents" disabled={!hydrated}>
      <DashboardBody
        data={data}
        weeklyReport={weeklyReport}
        organizationName={session?.organization?.fullName ?? DEFAULT_ORGANIZATION_IDENTITY.fullName}
      />
    </fieldset>
  );
}
