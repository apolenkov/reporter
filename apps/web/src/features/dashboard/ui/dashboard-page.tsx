"use client";

import { DEFAULT_ORGANIZATION_IDENTITY } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../i18n/provider";
import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { mutationFailure } from "../../../shared/lib/errors/mutation-error-message";
import { DashboardContent } from "./dashboard-content";
import { useDashboardData } from "./reopen-requests-card/use-dashboard-data";

function DashboardNoPeriod() {
  const t = useTranslations("headDashboard");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
          {t("header.title")}
        </h1>
      </header>
      <div className="flex flex-col items-center justify-center rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] py-24 text-center">
        <p className="text-lg font-semibold text-[var(--color-foreground)]">
          {t("header.noPeriodTitle")}
        </p>
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
          {t("header.noPeriodBody")}
        </p>
      </div>
    </div>
  );
}

export function DashboardPage(): JSX.Element {
  const t = useTranslations("headDashboard");
  const session = useContext(SessionContext);
  const data = useDashboardData();
  if (data.weeklyQ.data?.status === "no-period") {
    return <DashboardNoPeriod />;
  }

  return (
    <DashboardContent
      organizationName={session?.organization?.fullName ?? DEFAULT_ORGANIZATION_IDENTITY.fullName}
      review={data.reviewQ.data}
      reviewState={{
        error: data.reviewQ.error,
        isError: data.reviewQ.isError,
        ...data.reviewRecovery,
      }}
      activity={data.activityQ.data}
      activityState={{
        error: data.activityQ.error,
        isError: data.activityQ.isError,
        ...data.activityRecovery,
      }}
      weeklyReport={data.weeklyQ.data}
      weeklyState={{
        error: data.weeklyQ.error,
        isError: data.weeklyQ.isError,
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
