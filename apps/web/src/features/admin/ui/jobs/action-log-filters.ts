import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";

import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import type { ActionLogFilters } from "./action-log-pagination";

const NARROW_MEDIA_QUERY = "(width < 40rem)";
const FAILED_ONLY = "1";
const ACTION_LOG_URL_FIELDS = [
  { name: "query", param: "actionQuery", fallback: "" },
  { name: "failed", param: "actionFailed", fallback: "", allowedValues: [FAILED_ONLY] },
] as const;
const SEARCH_DEBOUNCE_MS = 300;

function subscribeNarrow(change: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const media = window.matchMedia(NARROW_MEDIA_QUERY);
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}

export function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => typeof window.matchMedia === "function" && window.matchMedia(NARROW_MEDIA_QUERY).matches,
    () => false,
  );
}

export interface ActionLogFilterState {
  readonly filters: ActionLogFilters;
  readonly setQuery: (query: string) => void;
  readonly setFailedOnly: (failedOnly: boolean) => void;
  readonly reset: () => void;
}

export function useActionLogFilters(): ActionLogFilterState {
  const url = useUrlFilters(ACTION_LOG_URL_FIELDS);
  const filters: ActionLogFilters = {
    query: url.values.query,
    failedOnly: url.values.failed === FAILED_ONLY,
  };
  return {
    filters,
    setQuery: (query: string) => {
      url.setFilter("query", query.trim() ? query : "");
    },
    setFailedOnly: (failedOnly: boolean) => {
      url.setFilter("failed", failedOnly ? FAILED_ONLY : "");
    },
    reset: url.resetFilters,
  };
}

export function useDebouncedSearch(
  appliedQuery: string,
  applyQuery: (query: string) => void,
): readonly [string, (query: string) => void] {
  const [state, setState] = useState({ applied: appliedQuery, input: appliedQuery });
  if (state.applied !== appliedQuery) setState({ applied: appliedQuery, input: appliedQuery });
  const input = state.applied === appliedQuery ? state.input : appliedQuery;
  const applyLatest = useEffectEvent((query: string) => {
    applyQuery(query);
  });
  useEffect(() => {
    if (input === appliedQuery) return;
    const timer = window.setTimeout(() => {
      applyLatest(input);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [appliedQuery, input]);
  return [
    input,
    (query: string) => {
      setState({ applied: state.applied, input: query });
    },
  ] as const;
}
