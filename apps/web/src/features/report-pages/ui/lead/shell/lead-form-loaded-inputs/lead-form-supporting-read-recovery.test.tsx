import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { logClientError } from "../../../../../../shared/lib/errors/client-error-reporting";
import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { buildLeadLoadHarness, makeAssignedSection } from "../tests/lead-form-load-test-harness";
import { useLeadFormData } from "../use-lead-form-data/use-lead-form-data";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("../../../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/reporter/report",
}));
beforeEach(() => vi.clearAllMocks());

function readyRead(reportId: string) {
  return {
    section: makeReportSectionFixture({ reportId }),
    readOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
  };
}

// Read counts when the named read fails once and is retried.
const READ_CALLS = {
  active: { active: 2, history: 1, section: 0 },
  history: { active: 1, history: 2, section: 1 },
};

function expectReadOnlyOverview(mode: string, source: string) {
  if (mode !== "overview" || source !== "history") return;
  expect(screen.getByTestId("lead-status-overview-page")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Next → Review" })).not.toBeInTheDocument();
}

const expectRecovered = (mode: string): Promise<unknown> =>
  mode === "overview"
    ? screen.findByRole("button", { name: "Next → Review" })
    : screen.findByTestId("lead-report-form");

it("keeps report B's retry pending when report A's earlier retry settles", async () => {
  const reportA = "10000000-0000-4000-8000-000000000001";
  const reportB = "10000000-0000-4000-8000-000000000002";
  const retryA = Promise.withResolvers<unknown>();
  const retryB = Promise.withResolvers<unknown>();
  const attempts = new Map<string, number>();
  const oneRetryEach = new Map([
    [reportA, 2],
    [reportB, 2],
  ]);
  const { Wrapper } = buildLeadLoadHarness({
    byPeriodQueryFn: (rawInput) => {
      const { reportId } = z.object({ reportId: z.string() }).parse(rawInput);
      const count = (attempts.get(reportId) ?? 0) + 1;
      attempts.set(reportId, count);
      if (count === 1) return Promise.reject(new Error("Required read unavailable"));
      return reportId === reportA ? retryA.promise : retryB.promise;
    },
  });
  const { result, rerender } = renderHook(
    ({ reportId }) => useLeadFormData({ reportId, isSlidesMode: false }),
    { initialProps: { reportId: reportA }, wrapper: Wrapper },
  );
  const retryCurrent = () => {
    const state = result.current.readState;
    if (state.status !== "error") throw new Error("Expected a failed required read");
    return state.retry();
  };
  await waitFor(() => {
    expect(result.current.readState.status).toBe("error");
  });
  act(() => void retryCurrent());
  rerender({ reportId: reportB });
  await waitFor(() => {
    expect(result.current.readState).toMatchObject({
      status: "error",
      isRetrying: false,
    });
  });
  act(() => {
    void retryCurrent();
  });
  await waitFor(() => {
    expect(result.current.readState).toMatchObject({
      status: "error",
      isRetrying: true,
    });
  });
  await act(async () => {
    expect(attempts).toEqual(oneRetryEach);
    retryA.resolve(readyRead(reportA));
    await retryA.promise;
  });
  expect(result.current.targetReportId).toBe(reportB);
  expect(result.current.readState).toMatchObject({
    status: "error",
    isRetrying: true,
  });
  await act(async () => {
    retryB.resolve(readyRead(reportB));
    await retryB.promise;
  });
  await waitFor(() => {
    expect(result.current.readState.status).toBe("ready");
  });
  expect(result.current.byPeriodData?.section.reportId).toBe(reportB);
  expect(attempts).toEqual(oneRetryEach);
});

it.each(["viewSettings", "crossAuthors"] as const)(
  "fails closed when %s cannot be read and recovers through the shared retry",
  async (source) => {
    let attempts = 0;
    const failThenRecover = (): unknown => {
      if (++attempts === 1) return Promise.reject(new Error(`${source} unavailable`));
      if (source === "viewSettings") return { unifiedActivityView: false };
      return [];
    };
    const { Wrapper, activeQuery, viewSettingsQuery, crossAuthorsQuery } = buildLeadLoadHarness(
      source === "viewSettings"
        ? { viewSettingsQueryFn: failThenRecover }
        : { crossAuthorsQueryFn: failThenRecover },
    );
    const { result } = renderHook(
      () =>
        useLeadFormData({
          reportId: "10000000-0000-4000-8000-000000000001",
          isSlidesMode: false,
        }),
      { wrapper: Wrapper },
    );
    await waitFor(() => {
      expect(result.current.readState.status).toBe("error");
    });
    const state = result.current.readState;
    if (state.status !== "error") throw new Error("Expected a failed read");
    act(() => {
      void state.retry();
    });
    await waitFor(() => {
      expect(result.current.readState.status).toBe("ready");
    });
    expect(attempts).toBe(2);
    expect(activeQuery).toHaveBeenCalledTimes(1);
    expect(viewSettingsQuery).toHaveBeenCalledTimes(source === "viewSettings" ? 2 : 1);
    expect(crossAuthorsQuery).toHaveBeenCalledTimes(source === "crossAuthors" ? 2 : 1);
  },
);

describe.each(["edit", "slides", "overview"] as const)("Lead %s required reads", (mode) => {
  it.each(["active", "history"] as const)(
    "recovers the failed %s query without refetching the other required reads",
    async (source) => {
      const retry = Promise.withResolvers<unknown>();
      const failThenWait = vi
        .fn(() => retry.promise)
        .mockRejectedValueOnce(new Error(`${source} unavailable`));
      const { Wrapper, activeQuery, historyQuery, sectionQuery } = buildLeadLoadHarness({
        assigned: true,
        ...(source === "active"
          ? { activeQueryFn: failThenWait }
          : { historyQueryFn: failThenWait }),
      });
      render(<LeadForm mode={mode} />, { wrapper: Wrapper });
      const retryLabel = mode === "overview" && source === "history" ? "Retry editing" : "Retry";
      const button = await screen.findByRole("button", { name: retryLabel });
      expect(screen.queryByTestId("lead-form-skeleton")).not.toBeInTheDocument();
      expect(screen.queryByText("No open week")).not.toBeInTheDocument();
      expectReadOnlyOverview(mode, source);
      expect(logClientError).toHaveBeenCalled();
      fireEvent.click(button);
      await waitFor(() => {
        expect(button).toHaveAttribute("aria-disabled", "true");
      });
      fireEvent.click(button);
      expect(failThenWait).toHaveBeenCalledTimes(2);
      expect(activeQuery).toHaveBeenCalledTimes(READ_CALLS[source].active);
      expect(historyQuery).toHaveBeenCalledTimes(READ_CALLS[source].history);
      expect(sectionQuery).toHaveBeenCalledTimes(READ_CALLS[source].section);
      await act(async () => {
        retry.resolve(
          source === "active" ? makeAssignedSection() : { items: [], nextCursor: null },
        );
        await retry.promise;
      });
      await expectRecovered(mode);
      expect(screen.queryByRole("button", { name: retryLabel })).not.toBeInTheDocument();
      expect(sectionQuery).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])(
    "shows a terminal no-active state with pinned report %s",
    async (pinned) => {
      const { Wrapper, queryClient, sectionQuery, section } = buildLeadLoadHarness({
        activeQueryFn: () => null,
      });
      render(<LeadForm mode={mode} {...(pinned ? { reportId: section.reportId } : {})} />, {
        wrapper: Wrapper,
      });
      // A pinned overview stays readable and says so; every other view has nothing to show.
      const readableOverview = mode === "overview" && pinned;
      expect(
        await (readableOverview
          ? screen.findByText(/^No active reporting period is available\./)
          : screen.findByRole("heading", { level: 1, name: "No open week" })),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(queryClient.isFetching()).toBe(0);
      });
      expect(screen.queryByTestId("lead-form-skeleton")).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.queryByTestId("lead-report-form")).not.toBeInTheDocument();
      expect(sectionQuery).toHaveBeenCalledTimes(pinned ? 1 : 0);
      if (readableOverview) {
        expect(screen.getByTestId("lead-status-overview-page")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 1 })).toHaveAccessibleName(/^Week of .+/u);
      }
      expect(logClientError).not.toHaveBeenCalled();
    },
  );
});

describe("missing section supporting recovery", () => {
  it.each(["active", "history", "both"] as const)(
    "keeps %s failures retryable alongside a deterministic section 404",
    async (source) => {
      const activeRecovery = Promise.withResolvers<unknown>();
      const historyRecovery = Promise.withResolvers<unknown>();
      let activeAttempts = 0;
      let historyAttempts = 0;
      const missing = new TRPCClientError("No section found for user");
      Object.defineProperty(missing, "data", {
        value: { httpStatus: 404, code: "NOT_FOUND" },
        configurable: true,
      });
      const { Wrapper, sectionQuery, activeQuery, historyQuery, section } = buildLeadLoadHarness({
        activeQueryFn: () => {
          if (source === "history") return Promise.resolve(makeReportSectionFixture());
          if (++activeAttempts === 1) return Promise.reject(new Error("active unavailable"));
          return activeRecovery.promise;
        },
        historyQueryFn: () => {
          if (source === "active") return Promise.resolve({ items: [] });
          if (++historyAttempts === 1) return Promise.reject(new Error("history unavailable"));
          return historyRecovery.promise;
        },
        byPeriodQueryFn: () => Promise.reject(missing),
      });
      const { result } = renderHook(
        () => useLeadFormData({ reportId: section.reportId, isSlidesMode: false }),
        { wrapper: Wrapper },
      );
      await waitFor(() => {
        expect(sectionQuery).toHaveBeenCalledOnce();
      });
      await waitFor(
        () => {
          expect(result.current.readState.status).toBe("error");
        },
        { timeout: 1000 },
      );
      const retry = () => {
        const state = result.current.readState;
        if (state.status !== "error") {
          throw new Error("Expected retryable supporting error");
        }
        return state.retry();
      };
      let first: Promise<unknown> | undefined;
      act(() => {
        first = retry();
        expect(retry()).toBe(first);
      });
      expect(result.current.readState).toMatchObject({
        status: "error",
        isRetrying: true,
      });
      expect(sectionQuery).toHaveBeenCalledOnce();
      await act(async () => {
        activeRecovery.resolve(makeReportSectionFixture());
        historyRecovery.resolve({ items: [] });
        await first;
      });
      await waitFor(() => {
        expect(result.current.readState.status).toBe("unavailable");
      });
      expect(activeQuery).toHaveBeenCalledTimes(source === "history" ? 1 : 2);
      expect(historyQuery).toHaveBeenCalledTimes(source === "active" ? 1 : 2);
      expect(sectionQuery).toHaveBeenCalledOnce();
    },
  );
});
