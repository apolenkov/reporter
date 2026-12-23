import { defaultShouldDehydrateQuery, QueryClient } from "@tanstack/react-query";
import superjson from "superjson";

import { getClientErrorDetails } from "../errors/client-error-reporting";
import { QUERY_STALE_TIME_MS } from "./query-constants";

// Preserve three transient retries; the 4xx predicate only short-circuits
// deterministic client errors.
const DEFAULT_QUERY_RETRY_COUNT = 3;

// Deterministic client errors (4xx / BAD_REQUEST / NOT_FOUND) cannot succeed on retry.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (getClientErrorDetails(error).isDeterministicClientError) {
    return false;
  }
  return failureCount < DEFAULT_QUERY_RETRY_COUNT;
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_STALE_TIME_MS,
        refetchOnWindowFocus: true,
        retry: shouldRetryQuery,
      },
      dehydrate: {
        serializeData: superjson.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
      hydrate: {
        deserializeData: superjson.deserialize,
      },
    },
  });
}
