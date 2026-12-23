interface RefreshableRead {
  readonly isError: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
}

/** One notice for several reads: covers the failed refreshes whose data is still on screen. */
export function staleReads(reads: readonly RefreshableRead[]): {
  readonly updatedAt: number;
  readonly retrying: boolean;
  readonly retry: () => void;
} | null {
  const stale = reads.filter((read) => read.isError && read.data !== undefined);
  if (stale.length === 0) return null;
  return {
    updatedAt: Math.min(...stale.map((read) => read.dataUpdatedAt)),
    retrying: stale.some((read) => read.isFetching),
    retry: () => {
      for (const read of stale) void read.refetch();
    },
  };
}
