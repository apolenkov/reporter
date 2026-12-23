import "server-only";

import {
  dehydrate,
  type DehydratedState,
  type InfiniteData,
  type InfiniteQueryExecuteOptions,
  QueryClient,
  type QueryExecuteOptions,
  type QueryKey,
} from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink, routerType, type TRPCClient } from "@trpc/client";
import { createTRPCOptionsProxy, type TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@weeklyreport/api/infrastructure/trpc/trpc/trpc.router";
import { AUTH_COOKIE_NAME } from "@weeklyreport/shared";
import { cookies } from "next/headers";
import { cache } from "react";
import superjson from "superjson";

import { QUERY_STALE_TIME_MS } from "../../lib/query/query-constants";
import { requireApiUrl, shouldUseDevAuthFallback } from "../transport/api-url";
import { forwardedForHeader } from "../transport/forwarded-for";
import { isDocumentNavigation } from "../transport/request-headers";

// One short deadline covers the whole server prefetch chain: a slow API must
// never hold first paint beyond this budget.
export const SERVER_PREFETCH_TIMEOUT_MS = 1500;

export interface ServerQueryContext {
  readonly queryClient: QueryClient;
  readonly trpc: TRPCOptionsProxy<AppRouter>;
  readonly deadline: number;
}

// Weak map keyed by the request-local client: a query dehydrated by an outer
// boundary is not sent again by a nested one.
const sentQueryVersions = new WeakMap<QueryClient, Map<string, number>>();

function makeServerQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME_MS,
        retry: false,
      },
      dehydrate: {
        serializeData: superjson.serialize,
      },
      hydrate: {
        deserializeData: superjson.deserialize,
      },
    },
  });
}

async function waitWithinBudget(task: Promise<unknown>, deadline: number): Promise<void> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) return;
  const timeoutState: { timer?: ReturnType<typeof setTimeout> } = {};
  const timeout = new Promise<void>((resolve) => {
    timeoutState.timer = setTimeout(resolve, remaining);
  });
  try {
    await Promise.race([task.then(() => undefined), timeout]);
  } finally {
    if (timeoutState.timer !== undefined) clearTimeout(timeoutState.timer);
  }
}

function createServerTrpcClient(
  apiUrl: string,
  requestHeaders: Readonly<Record<string, string>> | undefined,
  signal: AbortSignal,
): TRPCClient<AppRouter> {
  return createTRPCClient({
    router: routerType<AppRouter>(),
    links: [
      httpBatchLink({
        url: `${apiUrl}/trpc`,
        maxItems: 1,
        transformer: superjson,
        ...(requestHeaders ? { headers: requestHeaders } : {}),
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            cache: "no-store",
            signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal,
          }),
      }),
    ],
  });
}

async function buildServerQueryContext(): Promise<ServerQueryContext | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
  if (!token && !shouldUseDevAuthFallback()) return null;
  const forwardedFor = await forwardedForHeader();
  const apiUrl = requireApiUrl();
  const queryClient = makeServerQueryClient();
  const signal = AbortSignal.timeout(SERVER_PREFETCH_TIMEOUT_MS);
  const requestHeaders: Record<string, string> = {
    ...(token ? { cookie: `${AUTH_COOKIE_NAME}=${token}` } : {}),
    ...(forwardedFor === undefined ? {} : { "X-Forwarded-For": forwardedFor }),
  };
  const client = createServerTrpcClient(
    apiUrl,
    Object.keys(requestHeaders).length > 0 ? requestHeaders : undefined,
    signal,
  );
  const trpc = createTRPCOptionsProxy<AppRouter>({ client, queryClient });
  return {
    queryClient,
    trpc,
    deadline: Date.now() + SERVER_PREFETCH_TIMEOUT_MS,
  };
}

export const getServerQueryContext = cache(async (): Promise<ServerQueryContext | null> => {
  try {
    if (!(await isDocumentNavigation())) return null;
    return await buildServerQueryContext();
  } catch {
    // Prefetch is only an acceleration; an unavailable request scope or API
    // configuration leaves the browser to load the page as before.
    return null;
  }
});

export async function prefetchServerQuery<
  TQueryFnData,
  TError,
  TQueryKey extends QueryKey = QueryKey,
>(
  context: ServerQueryContext,
  options: QueryExecuteOptions<TQueryFnData, TError, TQueryFnData, TQueryFnData, TQueryKey>,
): Promise<void> {
  if (Date.now() >= context.deadline) return;
  const task = context.queryClient
    .query<TQueryFnData, TError, TQueryFnData, TQueryFnData, TQueryKey>(options)
    .catch(() => undefined);
  await waitWithinBudget(task, context.deadline);
}

export async function prefetchServerInfiniteQuery<
  TQueryFnData,
  TError,
  TQueryKey extends QueryKey = QueryKey,
  TPageParam = unknown,
>(
  context: ServerQueryContext,
  options: InfiniteQueryExecuteOptions<
    TQueryFnData,
    TError,
    InfiniteData<TQueryFnData, TPageParam>,
    TQueryKey,
    TPageParam
  >,
): Promise<void> {
  if (Date.now() >= context.deadline) return;
  const task = context.queryClient
    .infiniteQuery<
      TQueryFnData,
      TError,
      InfiniteData<TQueryFnData, TPageParam>,
      TQueryKey,
      TPageParam
    >(options)
    .catch(() => undefined);
  await waitWithinBudget(task, context.deadline);
}

/** Only successful answers for this request cross the server/client boundary. */
export function dehydrateServerQueryClient(client: QueryClient): DehydratedState {
  const sent = sentQueryVersions.get(client) ?? new Map<string, number>();
  sentQueryVersions.set(client, sent);
  return dehydrate(client, {
    shouldDehydrateQuery: (query) => {
      if (query.state.status !== "success" || query.state.data === undefined) return false;
      if (query.state.dataUpdatedAt <= (sent.get(query.queryHash) ?? -1)) return false;
      sent.set(query.queryHash, query.state.dataUpdatedAt);
      return true;
    },
  });
}
