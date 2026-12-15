import type { QueryObserverResult } from "@tanstack/react-query";

import { makeQueryState, type QueryStateInput } from "../../../test-utils/query-state";

// The search response carries hits beside an omission disclosure; tests name
// the hits and this wraps them in the response shape.
interface SearchStateData {
  hits: readonly unknown[];
  omissions: { risks: number; decisions: number; unknown: boolean };
}

export const searchState = ({
  data,
  ...state
}: QueryStateInput<readonly unknown[] | undefined>): QueryObserverResult<
  SearchStateData | undefined
> =>
  makeQueryState({
    ...state,
    data: data && {
      hits: data,
      omissions: { risks: 0, decisions: 0, unknown: false },
    },
  });

export type QueryResult = QueryObserverResult;

// Mock tRPC + useQuery to drive search without a network; next/navigation so
// router.push does not need the app shell.
export interface UseQueryOptions {
  queryKey?: readonly unknown[];
  enabled?: boolean;
}

export const ITEM_ID = "11111111-1111-4111-8111-111111111111";

export const REPORT_ID = "22222222-2222-4222-8222-222222222222";

export const SECTION_ID = "33333333-3333-4333-8333-333333333333";

export const PROJECT_ID = "44444444-4444-4444-8444-444444444444";

export function itemHit(
  id: string,
  title: string,
): {
  type: "item";
  id: string;
  title: string;
  snippet: string;
  rank: number;
  projectId: string;
  reportId: string;
  reportSectionId: string;
  createdAt: string;
} {
  return {
    type: "item" as const,
    id,
    title,
    snippet: title,
    rank: 0.9,
    projectId: PROJECT_ID,
    reportId: REPORT_ID,
    reportSectionId: SECTION_ID,
    createdAt: "2026-05-06T08:00:00.000Z",
  };
}
