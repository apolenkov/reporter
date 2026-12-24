"use client";

import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

import { copyReportSearchParams } from "../../../lib/navigation/report-search-params";

interface PendingNavigation {
  readonly pathname: string;
  readonly observedQuery: string;
  readonly inFlightQuery: string;
  readonly desiredQuery: string;
  readonly desiredMethod: "push" | "replace";
}

type PublishPending = (pending: PendingNavigation | null) => void;
type QueryOverrides = Record<string, string | null>;
export type UpdateQuery = (overrides: QueryOverrides, method?: "push" | "replace") => void;

interface ReportQueryNavigation {
  readonly buildQuery: (overrides: QueryOverrides) => string;
  readonly updateQuery: UpdateQuery;
  readonly controlParams: URLSearchParams;
}

interface QueryChange {
  readonly overrides: QueryOverrides;
  readonly method: "push" | "replace";
}

interface ObservedLocation {
  readonly pathname: string;
  readonly observedQuery: string;
  readonly router: AppRouterInstance;
  readonly publishPending: PublishPending;
}

interface ReportNavigation extends ObservedLocation {
  readonly searchParams: Pick<URLSearchParams, "toString">;
  readonly stripParams: readonly string[];
  readonly pendingNavigationRef: RefObject<PendingNavigation | null>;
}

function buildReportQuery(
  searchParams: Pick<URLSearchParams, "toString">,
  stripParams: readonly string[],
  overrides: QueryOverrides,
): string {
  const next = copyReportSearchParams(searchParams);
  for (const key of stripParams) next.delete(key);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
  }
  return next.toString();
}

// The URL still shows what this pending navigation started from or asked for.
function isAwaiting(
  pending: PendingNavigation | null,
  pathname: string,
  observedQuery: string,
): pending is PendingNavigation {
  return (
    pending?.pathname === pathname &&
    (observedQuery === pending.observedQuery || observedQuery === pending.inFlightQuery)
  );
}

function reportUrl(pathname: string, query: string): string {
  const suffix = query ? `?${query}` : "";
  return `${pathname}${suffix}`;
}

function settlePendingNavigation(
  pending: PendingNavigation,
  { pathname, observedQuery, router, publishPending }: ObservedLocation,
): void {
  if (!isAwaiting(pending, pathname, observedQuery)) {
    publishPending(null);
    return;
  }
  if (observedQuery !== pending.inFlightQuery) return;
  if (observedQuery === pending.desiredQuery) {
    publishPending(null);
    return;
  }
  // Advance before navigating so repeated effects cannot replay an acknowledgement.
  publishPending({
    ...pending,
    observedQuery,
    inFlightQuery: pending.desiredQuery,
    desiredMethod: "replace",
  });
  router[pending.desiredMethod](reportUrl(pathname, pending.desiredQuery), { scroll: false });
}

function queueQuery(
  pending: PendingNavigation,
  { overrides, method }: QueryChange,
  { stripParams, publishPending }: ReportNavigation,
): void {
  const desiredQuery = buildReportQuery(
    new URLSearchParams(pending.desiredQuery),
    stripParams,
    overrides,
  );
  publishPending({
    ...pending,
    desiredQuery,
    desiredMethod: method === "push" ? "push" : pending.desiredMethod,
  });
}

function startQuery({ overrides, method }: QueryChange, navigation: ReportNavigation): void {
  const { pathname, observedQuery, searchParams, stripParams, router, publishPending } = navigation;
  const desiredQuery = buildReportQuery(searchParams, stripParams, overrides);
  publishPending(
    desiredQuery === observedQuery
      ? null
      : {
          pathname,
          observedQuery,
          inFlightQuery: desiredQuery,
          desiredQuery,
          desiredMethod: "replace",
        },
  );
  if (desiredQuery !== observedQuery) {
    router[method](reportUrl(pathname, desiredQuery), { scroll: false });
  }
}

// Back may land on the in-flight URL; it must still supersede queued selections.
function usePopStateCancel(publishPending: PublishPending): void {
  useEffect(() => {
    const cancelPending = () => {
      publishPending(null);
    };
    window.addEventListener("popstate", cancelPending);
    return () => {
      window.removeEventListener("popstate", cancelPending);
    };
  }, [publishPending]);
}

function usePendingNavigation(pathname: string, observedQuery: string, router: AppRouterInstance) {
  const pendingNavigationRef = useRef<PendingNavigation | null>(null);
  const [pendingNavigation, setPendingNavigation] = useState<PendingNavigation | null>(null);
  const publishPending = useCallback((pending: PendingNavigation | null) => {
    pendingNavigationRef.current = pending;
    setPendingNavigation(pending);
  }, []);
  useEffect(() => {
    const pending = pendingNavigationRef.current;
    if (!pending) return;
    settlePendingNavigation(pending, { pathname, observedQuery, router, publishPending });
  }, [pathname, observedQuery, router, publishPending]);
  usePopStateCancel(publishPending);
  const controlQuery = isAwaiting(pendingNavigation, pathname, observedQuery)
    ? pendingNavigation.desiredQuery
    : observedQuery;
  return {
    pendingNavigationRef,
    publishPending,
    controlParams: new URLSearchParams(controlQuery),
  };
}

function useUpdateQuery({
  pathname,
  observedQuery,
  searchParams,
  stripParams,
  router,
  pendingNavigationRef,
  publishPending,
}: ReportNavigation) {
  return useCallback(
    (overrides: QueryOverrides, method: "push" | "replace" = "replace") => {
      const location = { pathname, observedQuery, searchParams, stripParams, router };
      const navigation = { ...location, pendingNavigationRef, publishPending };
      const change = { overrides, method };
      const pending = pendingNavigationRef.current;
      if (isAwaiting(pending, pathname, observedQuery)) queueQuery(pending, change, navigation);
      else startQuery(change, navigation);
    },
    [
      pathname,
      observedQuery,
      searchParams,
      stripParams,
      router,
      pendingNavigationRef,
      publishPending,
    ],
  );
}

export function useReportQueryNavigation(stripParams: readonly string[]): ReportQueryNavigation {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const observedQuery = searchParams.toString();
  const { pendingNavigationRef, publishPending, controlParams } = usePendingNavigation(
    pathname,
    observedQuery,
    router,
  );

  const buildQuery = useCallback(
    (overrides: QueryOverrides) => {
      const qs = buildReportQuery(controlParams, stripParams, overrides);
      return qs ? `?${qs}` : "";
    },
    [controlParams, stripParams],
  );

  const location = { pathname, observedQuery, searchParams, stripParams, router };
  const updateQuery = useUpdateQuery({ ...location, pendingNavigationRef, publishPending });

  return { buildQuery, updateQuery, controlParams };
}
