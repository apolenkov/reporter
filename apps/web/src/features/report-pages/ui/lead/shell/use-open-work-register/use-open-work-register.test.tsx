import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import type { LeadOpenWorkHistoryOccurrence } from "@weeklyreport/shared";
import { type ReactNode, useEffect } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register/open-work-register";
import { useOpenWorkRegister } from "./use-open-work-register";

const TARGET_REPORT_ID = "40000000-0000-4000-8000-000000000001";
const SOURCE_REPORT_ID = "40000000-0000-4000-8000-000000000002";
const SECTION_ID = "40000000-0000-4000-8000-000000000003";
const PROJECT_ID = "40000000-0000-4000-8000-000000000004";
const STABLE_ID = "40000000-0000-4000-8000-000000000005";

function occurrence(): LeadOpenWorkHistoryOccurrence {
  return {
    source: "published",
    reportId: SOURCE_REPORT_ID,
    reportSectionId: SECTION_ID,
    periodStart: new Date("2026-07-06T00:00:00.000Z"),
    periodEnd: new Date("2026-07-12T00:00:00.000Z"),
    parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
    item: {
      id: "40000000-0000-4000-8000-000000000006",
      stableId: STABLE_ID,
      projectId: PROJECT_ID,
      activityId: null,
      type: "current",
      text: "Resume settlement rollout",
      tag: "delivery",
      workflowStatus: "paused",
      carriedOver: false,
      pausedReason: "Waiting for the provider",
      stageNames: ["Development"],
    },
  };
}

function createWrapper(query: (input: unknown) => unknown) {
  const { proxy } = createMockTRPC([{ path: ["leadForm", "openWork"], query: vi.fn(query) }]);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}

function RegisterCard() {
  const register = useOpenWorkRegister(TARGET_REPORT_ID, []);
  return (
    <OpenWorkRegister
      query={register}
      actionsDisabled={false}
      disabledReason={null}
      onOpen={vi.fn()}
    />
  );
}

function renderRegister(query: (input: unknown) => unknown) {
  const wrapper = createWrapper(query);
  const states: { loading: boolean; items: number; stale: boolean }[] = [];
  const hook = renderHook(
    () => {
      const register = useOpenWorkRegister(TARGET_REPORT_ID, []);
      useEffect(() => {
        states.push({
          loading: register.isLoading,
          items: register.openItems.length,
          stale: Boolean(register.stale),
        });
      }, [register]);
      return register;
    },
    { wrapper },
  );
  return { ...hook, states };
}

describe("useOpenWorkRegister", () => {
  it("keeps the card and the focused Retry while a failed first read reloads", async () => {
    const answer = Promise.withResolvers<undefined>();
    const read = vi.fn<() => Promise<unknown>>().mockRejectedValueOnce(new Error("down"));
    read.mockImplementation(async () => {
      await answer.promise;
      return { occurrences: [occurrence()], nextCursor: null };
    });
    render(<RegisterCard />, { wrapper: createWrapper(read) });
    const retry = await screen.findByRole("button", { name: "Retry open work" });
    retry.focus();

    fireEvent.click(retry);
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByText(/Checking earlier work/u)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Retry open work" })).toBe(retry);
    expect(document.activeElement).toBe(retry);

    await act(async () => {
      answer.resolve(undefined);
      await answer.promise;
    });
    expect(await screen.findByText("1 earlier open item")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry open work" })).toBeNull();
  });

  it("never declares a partial read complete before fetching the next page", async () => {
    const page = Promise.withResolvers<undefined>();
    const nextPage = vi.fn(async () => {
      await page.promise;
      return { occurrences: [occurrence()], nextCursor: null };
    });
    const { result, states } = renderRegister((input) =>
      (input as { cursor?: string }).cursor ? nextPage() : { occurrences: [], nextCursor: "older" },
    );
    await waitFor(() => {
      expect(nextPage).toHaveBeenCalledOnce();
    });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.stale).toBeUndefined();
    page.resolve(undefined);
    await waitFor(() => {
      expect(result.current.openItems).toHaveLength(1);
    });
    expect(states).toContainEqual({ loading: true, items: 0, stale: false });
    expect(
      states.filter((state) => state.items === 0).every((state) => state.loading && !state.stale),
    ).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it("retains a complete list as stale after a failed refresh with no unread page", async () => {
    let offline = false;
    const { result } = renderRegister(() => {
      if (offline) throw new Error("Refresh unavailable");
      return { occurrences: [occurrence()], nextCursor: null };
    });
    await waitFor(() => {
      expect(result.current.openItems).toHaveLength(1);
    });
    offline = true;
    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(result.current.stale?.retrying).toBe(false);
    });
    expect(result.current.openItems).toHaveLength(1);
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });

  it("automatically exhausts every cursor page before declaring completeness", async () => {
    const { result } = renderRegister((input) => {
      const cursor = (input as { readonly cursor?: string }).cursor;
      return cursor
        ? { occurrences: [occurrence()], nextCursor: null }
        : { occurrences: [], nextCursor: "older-page" };
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
      expect(result.current.openItems).toHaveLength(1);
    });
    expect(result.current.openItems[0]?.occurrence.item.stableId).toBe(STABLE_ID);
    expect(result.current.terminalItems).toEqual([]);
  });

  it("keeps an incomplete register failed after a full retry drops the next-page flag", async () => {
    let firstPageDown = false;
    let failedRetries = 0;
    const { result } = renderRegister((input) => {
      const cursor = (input as { readonly cursor?: string }).cursor;
      if (cursor) throw new Error("Older page is down");
      if (firstPageDown) {
        failedRetries += 1;
        throw new Error("The register is down");
      }
      return { occurrences: [occurrence()], nextCursor: "older-page" };
    });

    // The first page loaded and the second is down: the paging failure speaks, not staleness.
    await waitFor(() => {
      expect(result.current.error).toMatch(/could not be loaded/u);
    });
    expect(result.current.stale).toBeUndefined();

    // A retry offline fails the loaded page too. TanStack then clears the next-page
    // flag while the kept data stays one page short: relabeling it "stale" would
    // hide that the register is incomplete, so the failure has to stay a failure.
    firstPageDown = true;
    act(() => {
      result.current.retry();
    });
    await waitFor(() => {
      expect(failedRetries).toBeGreaterThan(0);
      expect(result.current.isLoading).toBe(false);
      expect(result.current.error).toMatch(/could not be loaded/u);
    });
    expect(result.current.stale).toBeUndefined();
  });
});
