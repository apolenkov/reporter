import type { JSX } from "react";

import {
  deriveTrendsWindow,
  latestPeriodPair,
  type TrendsWindowRange,
  trendsWindowRangeFromParam,
} from "../../../../features/analytics";
import {
  prefetchAuthMe,
  prefetchedAuthUserId,
} from "../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
  prefetchServerQuery,
  type ServerQueryContext,
} from "../../../../shared/server/query/server-query-context";
import { TrendsPageClient } from "./trends-page-client";

interface Props {
  readonly searchParams: Promise<{
    readonly range?: string | string[];
    readonly periodTo?: string | string[];
  }>;
}

async function prefetchTrends(
  context: ServerQueryContext,
  range: TrendsWindowRange,
  periodTo: string | null,
): Promise<void> {
  const session = await prefetchAuthMe(context);
  if (session === null) return;
  const { analytics } = context.trpc;
  // Same zone and fallback as useOrganizationTimeZone, so the browser asks for the same window.
  const timeZone = session.organization?.timeZone ?? "UTC";
  const window = deriveTrendsWindow(new Date(), timeZone, { range, periodTo });
  const history = analytics.trafficLightHistory.queryOptions(window);
  await Promise.all([
    prefetchServerQuery(context, history),
    prefetchServerQuery(context, analytics.leadVelocity.queryOptions(window)),
  ]);
  const pair = latestPeriodPair(context.queryClient.getQueryData(history.queryKey)?.periods ?? []);
  if (pair) await prefetchServerQuery(context, analytics.periodComparison.queryOptions(pair));
}

function scalar(value: string | string[] | undefined) {
  return typeof value === "string" ? value : null;
}

export default async function TrendsPage({ searchParams }: Props): Promise<JSX.Element> {
  const { range, periodTo } = await searchParams;
  const context = await getServerQueryContext();
  if (context) {
    await prefetchTrends(context, trendsWindowRangeFromParam(scalar(range)), scalar(periodTo));
  }
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;
  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <TrendsPageClient />
    </ServerQueryBoundary>
  );
}
