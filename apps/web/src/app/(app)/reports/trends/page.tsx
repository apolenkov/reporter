"use client";

import { useQuery } from "@tanstack/react-query";
import type { PeriodComparisonInput } from "@weeklyreport/shared";
import type { JSX } from "react";

import { deriveTrendsWindow, latestPeriodPair } from "../../../../features/analytics";
import { LeadSubmissionsTable } from "../../../../features/analytics/ui/lead-submissions.table";
import { PeriodComparisonTable } from "../../../../features/analytics/ui/period-comparison.table";
import { TrafficLightHistoryTable } from "../../../../features/analytics/ui/traffic-light-history.table";
import { TrendsSection } from "../../../../features/analytics/ui/trends-section";
import { useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import type {
  TRPCProcedureOutput,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

interface TrendsQueries {
  readonly history: TRPCQueryResult<TRPCProxy["analytics"]["trafficLightHistory"]>;
  readonly historyData:
    TRPCProcedureOutput<TRPCProxy["analytics"]["trafficLightHistory"]> | undefined;
  readonly velocity: TRPCQueryResult<TRPCProxy["analytics"]["leadVelocity"]>;
  readonly comparison: TRPCQueryResult<TRPCProxy["analytics"]["periodComparison"]>;
  readonly periodPair: PeriodComparisonInput | null;
}

function useTrendsQueries(): TrendsQueries {
  const trpc = useTRPC();
  // Window relative to now — seed period-ends and real reports keep advancing.
  const { periodFrom, periodTo } = deriveTrendsWindow(new Date());
  const history = useQuery(
    trpc.analytics.trafficLightHistory.queryOptions({
      periodFrom,
      periodTo,
    }),
  );
  const velocity = useQuery(
    trpc.analytics.leadVelocity.queryOptions({
      periodFrom,
      periodTo,
    }),
  );
  useQueryErrorHandler(history, {
    component: "TrendsPage",
    event: "analytics.traffic_light_history.load_failed",
    procedure: "analytics.trafficLightHistory",
  });
  useQueryErrorHandler(velocity, {
    component: "TrendsPage",
    event: "analytics.lead_velocity.load_failed",
    procedure: "analytics.leadVelocity",
  });
  // Latest two periods (ascending list); fixed dates go stale against the seed.
  const historyData = history.data;
  const periodPair = latestPeriodPair(historyData?.periods ?? []);
  const comparison = useQuery({
    ...trpc.analytics.periodComparison.queryOptions({
      periodA: periodPair?.periodA ?? periodFrom,
      periodB: periodPair?.periodB ?? periodTo,
    }),
    enabled: periodPair !== null,
  });
  useQueryErrorHandler(comparison, {
    component: "TrendsPage",
    event: "analytics.period_comparison.load_failed",
    procedure: "analytics.periodComparison",
  });

  return { history, historyData, velocity, comparison, periodPair };
}

function TrafficLightTrendsSection({
  history,
  historyData,
}: Pick<TrendsQueries, "history" | "historyData">) {
  const t = useTranslations("headDashboard");
  return (
    <TrendsSection
      headingId="trends-history-heading"
      title={t("trends.trafficLightTitle")}
      isError={history.isError}
      isLoading={history.isLoading}
      isRetrying={history.isFetching}
      onRetry={() => {
        void history.refetch().catch(() => undefined);
      }}
    >
      {historyData !== undefined ? (
        <TrafficLightHistoryTable {...historyData} headingId="trends-history-heading" />
      ) : null}
    </TrendsSection>
  );
}

function LeadSubmissionsTrendsSection({ velocity }: Pick<TrendsQueries, "velocity">) {
  const t = useTranslations("headDashboard");
  return (
    <TrendsSection
      headingId="trends-submissions-heading"
      title={t("trends.submissionsTitle")}
      isError={velocity.isError}
      isLoading={velocity.isLoading}
      isRetrying={velocity.isFetching}
      onRetry={() => {
        void velocity.refetch().catch(() => undefined);
      }}
    >
      {velocity.data !== undefined ? (
        <LeadSubmissionsTable rows={velocity.data} headingId="trends-submissions-heading" />
      ) : null}
    </TrendsSection>
  );
}

function PeriodComparisonTrendsSection({
  comparison,
  history,
  periodPair,
}: Pick<TrendsQueries, "comparison" | "history" | "periodPair">) {
  const t = useTranslations("headDashboard");
  const retry = () => {
    if (history.isError) void history.refetch().catch(() => undefined);
    if (comparison.isError) void comparison.refetch().catch(() => undefined);
  };

  return (
    <TrendsSection
      headingId="trends-comparison-heading"
      title={t("trends.comparisonTitle")}
      emptyMessage={
        !history.isLoading && !history.isError && periodPair === null
          ? t("trends.comparisonNeedTwo")
          : undefined
      }
      isError={history.isError || comparison.isError}
      isLoading={history.isLoading || comparison.isLoading}
      isRetrying={history.isFetching || comparison.isFetching}
      onRetry={retry}
    >
      {comparison.data !== undefined && periodPair !== null ? (
        <PeriodComparisonTable {...comparison.data} headingId="trends-comparison-heading" />
      ) : null}
    </TrendsSection>
  );
}

export default function TrendsPage(): JSX.Element {
  const t = useTranslations("headDashboard");
  const queries = useTrendsQueries();

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full min-w-0 max-w-7xl space-y-8 px-4 py-6 sm:px-6 lg:px-8"
    >
      <header>
        <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
          {t("trends.title")}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{t("trends.subtitle")}</p>
      </header>
      <TrafficLightTrendsSection {...queries} />
      <LeadSubmissionsTrendsSection velocity={queries.velocity} />
      <PeriodComparisonTrendsSection {...queries} />
    </main>
  );
}
