"use client";

import { useQuery } from "@tanstack/react-query";
import type { PeriodComparisonInput } from "@weeklyreport/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { JSX } from "react";

import {
  deriveTrendsWindow,
  latestPeriodPair,
  TRENDS_RANGE_PARAM,
  trendsRangeParamValue,
  type TrendsWindowRange,
  trendsWindowRangeFromParam,
} from "../../../../features/analytics";
import { LeadSubmissionsTable } from "../../../../features/analytics/ui/lead-submissions.table";
import { PeriodComparisonTable } from "../../../../features/analytics/ui/period-comparison.table";
import { TrafficLightHistoryTable } from "../../../../features/analytics/ui/traffic-light-history.table";
import { TrendsChangesBlock } from "../../../../features/analytics/ui/trends/trends-changes-block";
import { TrendsChangesSkeleton } from "../../../../features/analytics/ui/trends/trends-changes-skeleton";
import { TrendsWindowToggle } from "../../../../features/analytics/ui/trends/trends-window-toggle";
import { TrendsSection } from "../../../../features/analytics/ui/trends-section";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import { formatDateWithYear } from "../../../../shared/lib/format/format-date";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import type {
  TRPCProcedureOutput,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";

interface TrendsQueries {
  readonly history: TRPCQueryResult<TRPCProxy["analytics"]["trafficLightHistory"]>;
  readonly historyData:
    TRPCProcedureOutput<TRPCProxy["analytics"]["trafficLightHistory"]> | undefined;
  readonly velocity: TRPCQueryResult<TRPCProxy["analytics"]["leadVelocity"]>;
  readonly comparison: TRPCQueryResult<TRPCProxy["analytics"]["periodComparison"]>;
  readonly periodPair: PeriodComparisonInput | null;
  readonly today: string;
}

function useWindowQueries(periodFrom: string, periodTo: string) {
  const trpc = useTRPC();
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
  return { history, velocity };
}

function useComparisonQuery(
  periodPair: PeriodComparisonInput | null,
  window: PeriodComparisonInput,
) {
  const trpc = useTRPC();
  const comparison = useQuery({
    ...trpc.analytics.periodComparison.queryOptions({
      periodA: periodPair?.periodA ?? window.periodA,
      periodB: periodPair?.periodB ?? window.periodB,
    }),
    enabled: periodPair !== null,
  });
  useQueryErrorHandler(comparison, {
    component: "TrendsPage",
    event: "analytics.period_comparison.load_failed",
    procedure: "analytics.periodComparison",
  });
  return comparison;
}

function useTrendsQueries(range: TrendsWindowRange, end: string | null): TrendsQueries {
  const timeZone = useOrganizationTimeZone();
  const { periodFrom, periodTo } = deriveTrendsWindow(new Date(), timeZone, {
    range,
    periodTo: end,
  });
  const { history, velocity } = useWindowQueries(periodFrom, periodTo);
  // Latest two periods (ascending list); fixed dates go stale against the seed.
  const historyData = history.data;
  const periodPair = latestPeriodPair(historyData?.periods ?? []);
  const comparison = useComparisonQuery(periodPair, { periodA: periodFrom, periodB: periodTo });

  return { history, historyData, velocity, comparison, periodPair, today: periodTo };
}

type TrendsQueryState = Pick<
  TrendsQueries["history"] | TrendsQueries["velocity"] | TrendsQueries["comparison"],
  "data" | "dataUpdatedAt" | "isError" | "isFetching" | "refetch"
>;

// A failed refresh keeps the loaded table; only a load that never succeeded replaces it.
function failedToLoad(query: TrendsQueryState): boolean {
  return query.isError && query.data === undefined;
}

// The cards carry a summary line before the table and a scroll hint under it
// when the window spans several periods; the placeholders reserve both.
const HISTORY_SKELETON = { summary: true, hintClassName: "" } as const;
const SUBMISSIONS_SKELETON = { summary: false, hintClassName: "" } as const;
const COMPARISON_SKELETON = { summary: true, hintClassName: "xl:hidden" } as const;

function TrendsStaleNotice({ history, velocity, comparison }: TrendsQueries): JSX.Element | null {
  const queries: readonly TrendsQueryState[] = [history, velocity, comparison];
  const stale = queries.filter((query) => query.isError && query.data !== undefined);
  if (stale.length === 0) return null;
  return (
    <StaleDataNotice
      updatedAt={Math.min(...stale.map((query) => query.dataUpdatedAt))}
      retrying={stale.some((query) => query.isFetching)}
      onRetry={() => {
        for (const query of stale) void query.refetch().catch(() => undefined);
      }}
    />
  );
}

function TrafficLightTrendsSection({
  history,
  historyData,
  today,
}: Pick<TrendsQueries, "history" | "historyData" | "today">) {
  const t = useTranslations("headDashboard");
  return (
    <TrendsSection
      headingId="trends-history-heading"
      title={t("trends.trafficLightTitle")}
      isError={failedToLoad(history)}
      isLoading={history.isLoading}
      isRetrying={history.isFetching}
      skeleton={HISTORY_SKELETON}
      onRetry={() => {
        void history.refetch().catch(() => undefined);
      }}
    >
      {historyData !== undefined ? (
        <TrafficLightHistoryTable
          {...historyData}
          headingId="trends-history-heading"
          today={today}
        />
      ) : null}
    </TrendsSection>
  );
}

function LeadSubmissionsTrendsSection({
  velocity,
  today,
}: Pick<TrendsQueries, "velocity" | "today">) {
  const t = useTranslations("headDashboard");
  return (
    <TrendsSection
      headingId="trends-submissions-heading"
      title={t("trends.submissionsTitle")}
      isError={failedToLoad(velocity)}
      isLoading={velocity.isLoading}
      isRetrying={velocity.isFetching}
      skeleton={SUBMISSIONS_SKELETON}
      onRetry={() => {
        void velocity.refetch().catch(() => undefined);
      }}
    >
      {velocity.data !== undefined ? (
        <LeadSubmissionsTable
          rows={velocity.data}
          headingId="trends-submissions-heading"
          today={today}
        />
      ) : null}
    </TrendsSection>
  );
}

function retryComparisonSources({
  history,
  comparison,
}: Pick<TrendsQueries, "comparison" | "history">): void {
  if (history.isError) void history.refetch().catch(() => undefined);
  if (comparison.isError) void comparison.refetch().catch(() => undefined);
}

function PeriodComparisonTrendsSection({
  comparison,
  history,
  periodPair,
}: Pick<TrendsQueries, "comparison" | "history" | "periodPair">) {
  const t = useTranslations("headDashboard");
  return (
    <TrendsSection
      headingId="trends-comparison-heading"
      title={t("trends.comparisonTitle")}
      emptyMessage={
        !history.isLoading && !failedToLoad(history) && periodPair === null
          ? t("trends.comparisonNeedTwo")
          : undefined
      }
      isError={failedToLoad(history) || failedToLoad(comparison)}
      isLoading={history.isLoading || comparison.isLoading}
      isRetrying={history.isFetching || comparison.isFetching}
      skeleton={COMPARISON_SKELETON}
      onRetry={() => {
        retryComparisonSources({ history, comparison });
      }}
    >
      {comparison.data !== undefined && periodPair !== null ? (
        <PeriodComparisonTable {...comparison.data} headingId="trends-comparison-heading" />
      ) : null}
    </TrendsSection>
  );
}

function TrendsPageHeader({
  range,
  end,
  onRangeChange,
}: {
  readonly range: TrendsWindowRange;
  readonly end: string | null;
  readonly onRangeChange: (next: TrendsWindowRange) => void;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  const locale = useAppLocale();
  return (
    <header className="space-y-3">
      <h1 className="break-words font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)]">
        {t("trends.title")}
      </h1>
      <p className="mt-1 break-words text-sm text-[var(--color-muted-foreground)]">
        {end
          ? t("trends.through", { date: formatDateWithYear(new Date(end), locale) })
          : t("trends.subtitle")}
      </p>
      <TrendsWindowToggle value={range} onChange={onRangeChange} />
    </header>
  );
}

function useTrendsRange() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const range = trendsWindowRangeFromParam(getScalarSearchParam(searchParams, TRENDS_RANGE_PARAM));
  const changeRange = (next: TrendsWindowRange) => {
    if (next === range) return;
    const nextParams = new URLSearchParams(searchParams.toString());
    const value = trendsRangeParamValue(next);
    if (value === null) nextParams.delete(TRENDS_RANGE_PARAM);
    else nextParams.set(TRENDS_RANGE_PARAM, value);
    const query = nextParams.toString();
    const suffix = query.length > 0 ? `?${query}` : "";
    router.replace(`${pathname}${suffix}`, { scroll: false });
  };
  return { range, changeRange, end: getScalarSearchParam(searchParams, "periodTo") };
}

export function TrendsPageClient(): JSX.Element {
  const { range, changeRange, end } = useTrendsRange();
  const queries = useTrendsQueries(range, end);

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto w-full min-w-0 max-w-7xl space-y-8 px-[var(--app-gutter)] py-6"
    >
      <TrendsPageHeader
        end={end === queries.today ? end : null}
        range={range}
        onRangeChange={changeRange}
      />
      <TrendsStaleNotice {...queries} />
      {queries.historyData !== undefined && <TrendsChangesBlock history={queries.historyData} />}
      {queries.historyData === undefined && queries.history.isLoading && <TrendsChangesSkeleton />}
      <TrafficLightTrendsSection {...queries} />
      <LeadSubmissionsTrendsSection {...queries} />
      <PeriodComparisonTrendsSection {...queries} />
    </main>
  );
}
