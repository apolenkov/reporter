// @vitest-environment jsdom

import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  StaleReadsProvider,
  useStaleReadEntries,
  useStaleReadRegistration,
} from "./stale-reads-registry";

function source(overrides: Record<string, unknown>) {
  return {
    isError: true,
    data: ["one page loaded"],
    dataUpdatedAt: 1_700_000_000_000,
    isFetching: false,
    refetch: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function wrapper({ children }: { readonly children: ReactNode }) {
  return <StaleReadsProvider>{children}</StaleReadsProvider>;
}

function useEntriesFor(overrides: Record<string, unknown>) {
  useStaleReadRegistration("panel.read", source(overrides));
  return useStaleReadEntries();
}

describe("the page notice over a paged panel", () => {
  it("keeps the failed request for the next page out of the registry", async () => {
    const { result } = renderHook(() => useEntriesFor({ isFetchNextPageError: true }), {
      wrapper,
    });

    // The panel's paging control names that failure and retries it itself.
    await waitFor(() => {
      expect(result.current).toEqual([]);
    });
  });

  it("keeps the retry of a missing read while its repeat waits for the network", async () => {
    const paused = { isError: false, data: undefined, retryMissing: true, errorUpdateCount: 1 };
    const { result } = renderHook(() => useEntriesFor(paused), { wrapper });

    await waitFor(() => {
      expect(result.current).toHaveLength(1);
    });
  });

  it("stays quiet while a read loads for the first time", async () => {
    const first = { isError: false, data: undefined, retryMissing: true, errorUpdateCount: 0 };
    const { result } = renderHook(() => useEntriesFor({ ...first, isFetching: true }), { wrapper });

    await waitFor(() => {
      expect(result.current).toEqual([]);
    });
  });

  it("still registers a failed refresh of the loaded pages", async () => {
    const { result } = renderHook(() => useEntriesFor({ isFetchNextPageError: false }), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current).toHaveLength(1);
    });
  });
});
