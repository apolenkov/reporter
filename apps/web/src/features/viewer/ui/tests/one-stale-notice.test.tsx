// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/reports/report-a",
  useSearchParams: () => new URLSearchParams(),
}));

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { HeadReportShell } from "../../../report-pages/ui/head/head-report-shell";
import {
  makeWeeklyReportData,
  REPORT_ID,
} from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { ViewerReportShell } from "../viewer-report-shell";

const SESSION: SessionState = {
  user: { id: "head-1", name: "Head", email: "head@example.com", role: "head" },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

const base = makeWeeklyReportData("open");
// An acknowledgement control exists only for a section that belongs to a group.
const REPORT = {
  ...base,
  leadSections: base.leadSections.map((section) => ({
    ...section,
    groupId: "99999999-9999-4999-8999-999999999901",
    groupName: "Software Development",
  })),
};

const HISTORY_FAILED = "Period history unavailable";
const ROSTER_FAILED = "Could not load acknowledgements";

type Read = "report" | "history" | "roster";

function renderShell(...failing: Read[]) {
  return renderReport(ViewerReportShell, failing);
}

function renderReport(Shell: typeof ViewerReportShell, failing: Read[]) {
  const broken = new Set<Read>(failing);
  const calls = { report: 0, history: 0, roster: 0 };
  const answer = (read: Read, data: unknown) => () => {
    calls[read] += 1;
    return broken.has(read) ? Promise.reject(new Error("offline")) : data;
  };
  const { proxy } = createMockTRPC([
    { path: ["weeklyReport", "get"], queryByInput: answer("report", REPORT) },
    { path: ["reports", "compiledHistory"], query: answer("history", { entries: [] }) },
    {
      path: ["review", "acknowledgements"],
      queryByInput: answer("roster", [{ userId: "reader-1", userName: "Reader One" }]),
    },
    { path: ["review", "acknowledge"], mutation: true },
    { path: ["review", "verdict"], mutation: true },
    { path: ["review", "comment"], mutation: true },
    { path: ["review", "deleteComment"], mutation: true },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
    { path: ["archive", "archiveReport"], mutation: true },
    { path: ["archive", "unarchiveReport"], mutation: true },
    { path: ["pdfExport", "request"], mutation: true },
    { path: ["pdfExport", "status"], query: null },
  ]);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SessionContext.Provider value={SESSION}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>
  );
  render(<Shell reportId={REPORT_ID} mode="form" />, { wrapper });
  const loseConnection = async () => {
    broken.add("report").add("history").add("roster");
    await act(async () => {
      await client.refetchQueries();
    });
  };
  const refreshOnly = async (read: Read) => {
    broken.add(read);
    await act(async () => {
      await client.refetchQueries();
    });
  };
  return { broken, calls, loseConnection, refreshOnly };
}

const acknowledge = () => screen.findByRole("button", { name: /mark as read|acknowledge/i });

describe("one notice for a lost connection", () => {
  it("keeps the loaded history and roster quiet and retries all of them at once", async () => {
    const page = renderShell();
    await waitFor(async () => {
      expect(await acknowledge()).toBeEnabled();
    });
    await page.loseConnection();

    expect(await screen.findByTestId("stale-data-notice")).toBeVisible();
    expect(screen.queryByText(HISTORY_FAILED)).not.toBeInTheDocument();
    expect(screen.queryByText(ROSTER_FAILED)).not.toBeInTheDocument();
    expect(screen.queryByText("Period history not loaded yet")).not.toBeInTheDocument();
    expect(screen.queryByText("not loaded yet")).not.toBeInTheDocument();
    expect(await acknowledge()).toBeEnabled();
    expect(screen.getByText("Seen by Reader One")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    const before = { ...page.calls };
    page.broken.clear();
    // The publish button offers the same retry; take the one in the page notice.
    await userEvent.click(
      within(screen.getByTestId("stale-data-notice")).getByRole("button", { name: "Retry" }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();
    });
    expect(page.calls.report).toBeGreaterThan(before.report);
    expect(page.calls.history).toBeGreaterThan(before.history);
    expect(page.calls.roster).toBeGreaterThan(before.roster);
  });

  it("says calmly that history and roster are not loaded when there is nothing to keep", async () => {
    const page = renderShell("history", "roster");
    expect(await screen.findByText(ROSTER_FAILED)).toBeVisible();
    await page.loseConnection();

    expect(await screen.findByTestId("stale-data-notice")).toBeVisible();
    // Each part names what is missing: the history by its own object, the roster by its label.
    expect(screen.getByText("Period history not loaded yet")).toBeInTheDocument();
    expect(screen.getAllByText("not loaded yet")).toHaveLength(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(await acknowledge()).toBeDisabled();
  });

  it.each([["history"], ["roster"]] as const)(
    "keeps the loaded data when only the %s refresh fails",
    async (read) => {
      const page = renderShell();
      expect(await screen.findByText("Seen by Reader One")).toBeVisible();
      await page.refreshOnly(read);

      const line = await screen.findByTestId("stale-data-line");
      // The eye sees the shorthand and the retry; the live region says the
      // refresh itself failed, not just how old the data is.
      expect(line).toHaveTextContent(/data as of .+/);
      expect(within(line).getByRole("status")).toHaveTextContent("Could not refresh.");
      expect(within(line).getByRole("button", { name: "Retry" })).toBeInTheDocument();
      expect(screen.getAllByTestId("stale-data-line")).toHaveLength(1);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByText("Seen by Reader One")).toBeVisible();
      expect(await acknowledge()).toBeEnabled();
      expect(screen.queryByText(HISTORY_FAILED)).not.toBeInTheDocument();
      expect(screen.queryByText(ROSTER_FAILED)).not.toBeInTheDocument();
      expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();

      const before = page.calls[read];
      page.broken.clear();
      await userEvent.click(screen.getByRole("button", { name: "Retry" }));
      await waitFor(() => {
        expect(screen.queryByTestId("stale-data-line")).not.toBeInTheDocument();
      });
      expect(page.calls[read]).toBeGreaterThan(before);
    },
  );

  it.each([
    ["history", HISTORY_FAILED, ROSTER_FAILED],
    ["roster", ROSTER_FAILED, HISTORY_FAILED],
  ] as const)("lets the %s speak for itself when only it fails", async (read, own, other) => {
    renderShell(read);

    expect(await screen.findByText(own)).toBeVisible();
    expect(screen.queryByText(other)).not.toBeInTheDocument();
    expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();
    expect(screen.queryByText("Period history not loaded yet")).not.toBeInTheDocument();
    expect(screen.queryByText("not loaded yet")).not.toBeInTheDocument();
  });
});

it.each([
  ["head", HeadReportShell],
  ["viewer", ViewerReportShell],
] as const)(
  "retries history and roster together for %s when the report itself still refreshes",
  async (_audience, Shell) => {
    const page = renderReport(Shell, []);
    expect(await screen.findByText("Seen by Reader One")).toBeVisible();
    page.broken.add("history");
    await page.refreshOnly("roster");
    await screen.findAllByTestId("stale-data-line");
    expect(screen.getAllByTestId("stale-data-line")).toHaveLength(1);
    expect(screen.getByText("Seen by Reader One")).toBeVisible();
    expect(screen.queryByTestId("stale-data-notice")).toBeNull();
    const before = { ...page.calls };
    page.broken.clear();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.queryByTestId("stale-data-line")).not.toBeInTheDocument();
    });
    expect(page.calls.history).toBeGreaterThan(before.history);
    expect(page.calls.roster).toBeGreaterThan(before.roster);
  },
);

it.each([
  ["head", HeadReportShell],
  ["viewer", ViewerReportShell],
] as const)("keeps the %s period menu open through a lost connection", async (_audience, Shell) => {
  const page = renderReport(Shell, []);
  expect(await screen.findByText("Seen by Reader One")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Periods and more actions" }));
  const toggle = await screen.findByRole("switch");
  toggle.focus();
  await page.loseConnection();
  expect(await screen.findByTestId("stale-data-notice")).toBeVisible();
  expect(screen.queryByTestId("stale-data-line")).toBeNull();
  expect(screen.getByRole("switch")).toBe(toggle);
  expect(toggle).toHaveFocus();
  expect(screen.getByText("Seen by Reader One")).toBeVisible();
});
