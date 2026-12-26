// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionUser } from "../../../../../shared/lib/auth/session-provider";
import { makeQueryClient } from "../../../../../shared/lib/query/query-client";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { ViewerReportShell } from "../../../../viewer";
import { HeadReportShell } from "../../head/head-report-shell";
import { makeWeeklyReportData } from "../tests/weekly-report-page-harness";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import { WeeklyReportPage } from "../weekly-report-page/weekly-report-page";

const preload = vi.hoisted(() => vi.fn());
vi.mock("../../../../slides", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../../slides")>()),
  useSlidesPreload: preload,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/head/report/report-a",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../../../pdf-export", () => ({
  ExportPdfButton: ({ reportId, periodStatus }: { reportId: string; periodStatus: string }) => (
    <button type="button" disabled={periodStatus !== "published"}>
      Export {reportId}
    </button>
  ),
}));

const pending = new Promise<never>(() => undefined);

function makeReport(reportId: string, weekLabel: string) {
  return {
    status: "active" as const,
    reportId,
    periodStart: new Date("2026-07-06T00:00:00Z"),
    periodEnd: new Date("2026-07-12T00:00:00Z"),
    deadline: new Date("2026-07-10T15:00:00Z"),
    periodStatus: "open" as const,
    weekLabel,
    submissionCount: 0,
    totalLeads: 0,
    activeDeadlineReminderRuleId: null,
    portfolioOverview: [],
    leadSections: [],
    escalations: [],
    recordOmissions: { risks: 0, decisions: 0, unknown: false },
  };
}

function makeProviders(role: SessionUser["role"]) {
  const { proxy } = createMockTRPC([
    { path: ["reports", "compiledHistory"], query: { entries: [] } },
    {
      path: ["weeklyReport", "get"],
      queryByInput: (input) =>
        (input as { reportId?: string }).reportId !== "report-b"
          ? makeReport("report-a", "Report A period")
          : pending,
    },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
    { path: ["archive", "archiveReport"], mutation: true },
    { path: ["archive", "unarchiveReport"], mutation: true },
  ]);
  const client = makeQueryClient();

  return function Providers({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <SessionContext.Provider
          value={{
            user: {
              id: `${role}-user`,
              name: "Test User",
              email: `${role}@example.com`,
              role,
            },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    );
  };
}

function renderHead() {
  const Providers = makeProviders("head");
  return render(<HeadReportShell reportId="report-a" mode="form" />, {
    wrapper: Providers,
  });
}

function renderViewer() {
  const Providers = makeProviders("viewer");
  return render(<ViewerReportShell reportId="report-a" mode="form" />, {
    wrapper: Providers,
  });
}

describe("report shell report-key transitions", () => {
  it("hides report A content and open-period head actions while report B is pending", async () => {
    preload.mockClear();
    const rendered = renderHead();
    expect(preload).toHaveBeenLastCalledWith("head", false);
    expect(await screen.findByText(/No report content for Report A period/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /nothing to publish/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /export report-a/i })).toBeNull();

    expect(preload).toHaveBeenLastCalledWith("head", true);
    rendered.rerender(<HeadReportShell reportId="report-b" mode="form" />);

    await waitFor(() => {
      expect(preload).toHaveBeenLastCalledWith("head", false);
      expect(screen.queryByText(/Report A period/)).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", {
        name: /publish|reopen|nothing to publish/i,
      }),
    ).toBeNull();
    expect(screen.queryByRole("button", { name: /export report-a/i })).toBeNull();
  });

  it("hides report A content and viewer actions while report B is pending", async () => {
    preload.mockClear();
    const rendered = renderViewer();
    expect(preload).toHaveBeenLastCalledWith("head", false);
    expect(await screen.findByText(/No report content for Report A period/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /export report-a/i })).toBeDisabled();

    expect(preload).toHaveBeenLastCalledWith("head", true);
    rendered.rerender(<ViewerReportShell reportId="report-b" mode="form" />);

    await waitFor(() => {
      expect(preload).toHaveBeenLastCalledWith("head", false);
      expect(screen.queryByText(/Report A period/)).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: /export report-a/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /publish|reopen/i })).toBeNull();
  });

  it("exposes a stable landmark for the loaded report body", () => {
    renderWeeklyReportPage(makeWeeklyReportData("open"));

    const continuation = document.querySelector('[data-layout-key="report-body-continuation"]');
    expect(continuation).not.toBeNull();
    expect(continuation).toHaveAttribute("data-layout-stability", "position-width");
  });
});

describe("WeeklyReportPage — pending is not terminal emptiness", () => {
  it.each(["active", "no-period"] as const)(
    "keeps initial offline pending loading until actual %s response",
    async (outcome) => {
      const onlineBefore = onlineManager.isOnline();
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: 0 } },
      });
      const query = vi.fn(() =>
        outcome === "active" ? makeWeeklyReportData("open") : { status: "no-period" },
      );
      const { proxy } = createMockTRPC([
        { path: ["weeklyReport", "get"], queryByInput: query },
        { path: ["period", "publish"], mutation: true },
        { path: ["period", "reopen"], mutation: true },
        { path: ["archive", "archiveReport"], mutation: true },
        { path: ["archive", "unarchiveReport"], mutation: true },
        { path: ["review", "acknowledgements"], query: [] },
      ]);
      function Providers({ children }: { readonly children: ReactNode }) {
        return (
          <QueryClientProvider client={client}>
            <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
          </QueryClientProvider>
        );
      }
      onlineManager.setOnline(false);
      const rendered = render(<WeeklyReportPage />, { wrapper: Providers });
      try {
        await waitFor(() => {
          expect(client.getQueryCache().getAll()[0]?.state.fetchStatus).toBe("paused");
        });
        expect(query).not.toHaveBeenCalled();
        expect(screen.getByTestId("weekly-report-skeleton")).toBeInTheDocument();
        expect(screen.queryByText("No open period")).not.toBeInTheDocument();
        act(() => {
          onlineManager.setOnline(true);
        });
        await waitFor(() => {
          expect(query).toHaveBeenCalledOnce();
        });
        if (outcome === "no-period")
          expect(await screen.findByText("No open period")).toBeInTheDocument();
        else {
          await waitFor(() => {
            expect(screen.queryByTestId("weekly-report-skeleton")).not.toBeInTheDocument();
          });
          expect(screen.queryByText("No open period")).not.toBeInTheDocument();
          expect(
            document.getElementById("report-product-11111111-1111-4111-8111-cccccccccccc"),
          ).not.toBeNull();
        }
      } finally {
        rendered.unmount();
        client.clear();
        onlineManager.setOnline(onlineBefore);
      }
    },
  );
});
