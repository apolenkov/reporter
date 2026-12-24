import type {
  LeadDeckRequest,
  useLeadDeckPeriod,
  useLeadSlideSectionQueries,
} from "../slide-layout/use-lead-slides-data-helpers";

type LeadDeckPeriod = ReturnType<typeof useLeadDeckPeriod>;
type LeadSlideSectionQueries = ReturnType<typeof useLeadSlideSectionQueries>;

export interface LeadSlidesStale {
  readonly updatedAt: number;
  readonly isRetrying: boolean;
}

interface StaleCandidate {
  readonly isError: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly isFetching: boolean;
}

function staleRead(query: StaleCandidate) {
  if (!query.isError || query.data === undefined) return [];
  return [{ updatedAt: query.dataUpdatedAt, isFetching: query.isFetching }];
}

// A read is stale when it failed but an earlier answer is still on screen.
export function leadSlidesStale(
  period: LeadDeckPeriod,
  queries: LeadSlideSectionQueries,
): LeadSlidesStale | null {
  const failedReads = [
    ...period.staleReads,
    ...staleRead(queries.byPeriodQ),
    ...staleRead(queries.crossAuthorsQ),
  ];
  if (failedReads.length === 0) return null;
  return {
    updatedAt: Math.min(...failedReads.map((read) => read.updatedAt)),
    isRetrying: failedReads.some((read) => read.isFetching),
  };
}

export function isLeadSlidesLoading(
  request: LeadDeckRequest,
  period: LeadDeckPeriod,
  queries: LeadSlideSectionQueries,
): boolean {
  return (
    period.isLoading ||
    queries.byPeriodQ.isLoading ||
    (request.isOwnDeck && queries.crossAuthorsQ.isLoading)
  );
}

export function retryLeadSlides(
  request: LeadDeckRequest,
  period: LeadDeckPeriod,
  queries: LeadSlideSectionQueries,
): void {
  period.refetch();
  if (period.targetReportId === "") return;
  void queries.byPeriodQ.refetch({ throwOnError: true }).catch(() => undefined);
  if (request.isOwnDeck) void queries.crossAuthorsQ.refetch();
}
