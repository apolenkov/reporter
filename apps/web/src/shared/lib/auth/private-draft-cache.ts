import { hashKey, type InfiniteData, type Query, type QueryClient } from "@tanstack/react-query";
import type { MyHistoryResult } from "@weeklyreport/shared";

import type { TRPCProxy } from "../trpc/trpc";

type HistoryCache = MyHistoryResult | InfiniteData<MyHistoryResult>;

function withoutPrivateDiscovery(page: MyHistoryResult): MyHistoryResult {
  return {
    ...page,
    items: page.items.map((entry) => {
      if (!entry.retainedDrafts) return entry;
      const completeEntry = { ...entry };
      delete completeEntry.retainedDrafts;
      return completeEntry;
    }),
  };
}

function privateFilters(trpc: TRPCProxy) {
  return [
    trpc.reports.getActive.pathFilter(),
    trpc.leadForm.byPeriod.pathFilter(),
    trpc.leadForm.retainedIncompleteRecords.pathFilter(),
    trpc.leadForm.statusOverview.pathFilter(),
  ];
}

/**
 * True when a draft is cached or on its way. A disabled observer leaves an idle
 * query without data, which holds nothing.
 */
export function hasPrivateDraftQueries(client: QueryClient, trpc: TRPCProxy): boolean {
  return [...privateFilters(trpc), trpc.reports.myHistory.pathFilter()].some((filter) =>
    client
      .getQueryCache()
      .findAll(filter)
      .some(({ state }) => state.data !== undefined || state.fetchStatus !== "idle"),
  );
}

/**
 * Another person signed in: whatever the last one loaded goes, except the answer
 * that says who is here now. Called with session children unmounted.
 */
export async function clearAccountCache(client: QueryClient, trpc: TRPCProxy): Promise<void> {
  const [identity] = trpc.auth.me.queryOptions().queryKey;
  const others = {
    predicate: ({ queryKey }: Query) => hashKey([queryKey[0]]) !== hashKey([identity]),
  };
  await client.cancelQueries(others);
  client.removeQueries(others);
}

/** Called with session children unmounted: removing a query alone leaves mounted observers stale. */
export async function clearPrivateDraftCache(
  client: QueryClient,
  trpc: TRPCProxy,
  preserveCompleteHistory: boolean,
): Promise<void> {
  const privateQueries = privateFilters(trpc);
  const history = trpc.reports.myHistory.pathFilter();
  await Promise.all([...privateQueries, history].map((filter) => client.cancelQueries(filter)));
  for (const filter of privateQueries) client.removeQueries(filter);
  if (!preserveCompleteHistory) {
    client.removeQueries(history);
    return;
  }
  client.setQueriesData<HistoryCache>(history, (cached) => {
    if (!cached) return cached;
    return "pages" in cached
      ? { ...cached, pages: cached.pages.map(withoutPrivateDiscovery) }
      : withoutPrivateDiscovery(cached);
  });
  await client.invalidateQueries({ ...history, refetchType: "none" });
}
