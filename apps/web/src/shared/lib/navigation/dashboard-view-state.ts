"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { copyScalarSearchParams, getScalarSearchParam } from "./scalar-search-param";

export type DashboardQueueFilter = "pending";

export interface DashboardViewState {
  readonly queueFilter: DashboardQueueFilter | null;
  readonly risksExpanded: boolean;
  readonly queueHref: string;
  readonly risksHref: string;
  readonly setRisksExpanded: (expanded: boolean) => void;
}

const QUEUE_PARAM = "queue";
const RISKS_PARAM = "risks";
const PENDING_FILTER = "pending";
const SCALAR_KEYS = [QUEUE_PARAM, RISKS_PARAM] as const;

function buildHref(
  pathname: string,
  searchParams: URLSearchParams,
  overrides: Readonly<Record<string, string | null>>,
): string {
  const next = copyScalarSearchParams(searchParams, SCALAR_KEYS);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null) next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

function readView(
  params: URLSearchParams,
): Pick<DashboardViewState, "queueFilter" | "risksExpanded"> {
  return {
    queueFilter:
      getScalarSearchParam(params, QUEUE_PARAM) === PENDING_FILTER ? PENDING_FILTER : null,
    risksExpanded: getScalarSearchParam(params, RISKS_PARAM) === "1",
  };
}

export function useDashboardViewState(): DashboardViewState {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams.toString());
  const { queueFilter, risksExpanded } = readView(params);

  function navigate(overrides: Readonly<Record<string, string | null>>): void {
    router.push(buildHref(pathname, new URLSearchParams(searchParams.toString()), overrides), {
      scroll: false,
    });
  }

  function setRisksExpanded(expanded: boolean): void {
    navigate({ [RISKS_PARAM]: expanded ? "1" : null });
  }

  return {
    queueFilter,
    risksExpanded,
    queueHref: buildHref(pathname, params, {
      [QUEUE_PARAM]: queueFilter === null ? PENDING_FILTER : null,
    }),
    risksHref: buildHref(pathname, params, {
      [RISKS_PARAM]: risksExpanded ? null : "1",
    }),
    setRisksExpanded,
  };
}

/** The block of return requests inside the dashboard's urgent card. */
export const REOPEN_BLOCK_ID = "reopen-requests-block";
