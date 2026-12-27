// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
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

type Read = "active" | "publication" | "report" | "history" | "roster";

function renderShell(...failing: Read[]) {
  return renderReport(ViewerReportShell, failing);
}

function renderReport(Shell: typeof ViewerReportShell, failing: Read[], archived = false) {
  const broken = new Set<Read>(failing);
  const calls = { active: 0, publication: 0, report: 0, history: 0, roster: 0 };
  let held: Promise<void> | undefined;
  const answer = (read: Read, data: unknown) => async () => {
    calls[read] += 1;
    await held;
    if (broken.has(read)) throw new Error("offline");
    return data;
  };
  /** Keeps every following answer waiting until the returned function runs. */
  const holdAnswers = () => {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    held = promise.then(() => undefined);
    return async () => {
      held = undefined;
      await act(async () => {
        resolve(undefined);
        await promise;
      });
    };
  };
  const hasReport = (input: unknown) =>
    typeof input === "object" && input !== null && "reportId" in input;
  const { proxy } = createMockTRPC([
    {
      path: ["weeklyReport", "get"],
      queryByInput: (input) =>
        answer(
          hasReport(input) ? "report" : "active",
          archived ? { ...REPORT, status: "active", archived: true } : REPORT,
        )(),
    },
    {
      path: ["reports", "compiledHistory"],
      queryByInput: (input) =>
        answer(hasReport(input) ? "publication" : "history", {
          organizationTimeZone: "UTC",
          entries: hasReport(input)
            ? [{ reportId: REPORT_ID, publishedAt: new Date("2026-04-20T00:00:00Z") }]
            : [],
        })(),
    },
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
  return { broken, calls, holdAnswers, loseConnection, refreshOnly };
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

    // The header repeats the roster's words beside its Retry; the alert stands at the part itself.
    expect(await screen.findByRole("alert")).toHaveTextContent(own);
    if (read === "history") expect(screen.getByRole("alert")).toHaveClass("text-status-at-risk-fg");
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

describe.each([
  ["head", HeadReportShell],
  ["viewer", ViewerReportShell],
] as const)("%s partial failures", (_role, Shell) => {
  it.each([
    ["history", "roster"],
    ["roster", "history"],
  ] as const)("retries missing %s alongside stale %s", async (missing, stale) => {
    const page = renderReport(Shell, [missing]);
    // The header may repeat the same words beside its Retry; the alert is the part itself.
    expect(await screen.findByRole("alert")).toHaveTextContent(
      missing === "history" ? HISTORY_FAILED : ROSTER_FAILED,
    );
    await waitFor(() => {
      expect(page.calls[stale]).toBeGreaterThan(0);
    });
    await page.refreshOnly(stale);
    await screen.findByTestId("stale-data-line");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(ROSTER_FAILED)).toBeNull();
    const before = { ...page.calls };
    page.broken.clear();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(page.calls[missing]).toBeGreaterThan(before[missing]);
    });
    expect(page.calls[stale]).toBeGreaterThan(before[stale]);
    expect(await screen.findByText("Seen by Reader One")).toBeVisible();
  });

  it("keeps the retry button focused after history recovers", async () => {
    const page = renderReport(Shell, []);
    await screen.findByText("Seen by Reader One");
    page.broken.add("history");
    await page.refreshOnly("roster");
    const button = await screen.findByRole("button", { name: "Retry" });
    const line = screen.getByTestId("stale-data-line");
    page.broken.delete("history");
    const before = page.calls.roster;
    await userEvent.click(button);
    await waitFor(() => {
      expect(page.calls.roster).toBeGreaterThan(before);
    });
    expect(screen.getByTestId("stale-data-line")).toBe(line);
    expect(button).toHaveFocus();
  });
});

it.each(["active", "publication"] as const)("retries an isolated %s refresh", async (read) => {
  const page = renderReport(HeadReportShell, [], read === "publication");
  await waitFor(() => {
    expect(page.calls[read]).toBeGreaterThan(0);
  });
  await page.refreshOnly(read);
  const before = page.calls[read];
  const button = await screen.findByRole("button", { name: "Retry" });
  page.broken.clear();
  await userEvent.click(button);
  await waitFor(() => {
    expect(page.calls[read]).toBeGreaterThan(before);
  });
});

const HISTORY_GAP = "Period history not loaded yet";
it.each([
  { role: "head", Shell: HeadReportShell, read: "history", words: HISTORY_FAILED },
  { role: "head", Shell: HeadReportShell, read: "roster", words: ROSTER_FAILED },
  { role: "head", Shell: HeadReportShell, read: "active", words: HISTORY_GAP },
  { role: "head", Shell: HeadReportShell, read: "publication", words: HISTORY_GAP },
  { role: "viewer", Shell: ViewerReportShell, read: "history", words: HISTORY_FAILED },
  { role: "viewer", Shell: ViewerReportShell, read: "roster", words: ROSTER_FAILED },
  { role: "viewer", Shell: ViewerReportShell, read: "publication", words: HISTORY_GAP },
] as const)(
  "explains the $role header Retry and keeps it in place while the missing $read repeats",
  async ({ Shell, read, words }) => {
    // Only an archived report outside the list asks for its publication by id.
    const page = renderReport(Shell, [read], read === "publication");
    const button = await screen.findByRole("button", { name: "Retry" });
    const header = button.closest("header");
    if (!header) throw new Error("Retry is outside the report header");
    expect(await within(header).findByText(words)).toBeVisible();

    const release = page.holdAnswers();
    const before = page.calls[read];
    await userEvent.click(button);
    await waitFor(() => {
      expect(page.calls[read]).toBe(before + 1);
    });
    await waitFor(() => {
      expect(button).toHaveAttribute("aria-busy", "true");
    });
    expect(button).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(within(header).getByText(words)).toBeVisible();

    await release();
    await waitFor(() => {
      expect(button).not.toHaveAttribute("aria-busy");
    });
    expect(button).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(await within(header).findByText(words)).toBeVisible();

    page.broken.clear();
    await userEvent.click(button);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    });
  },
);

it.each([
  { role: "head", Shell: HeadReportShell },
  { role: "viewer", Shell: ViewerReportShell },
])("keeps the $role history caption while Retry waits offline", async ({ Shell }) => {
  const page = renderReport(Shell, ["history"]);
  const button = await screen.findByRole("button", { name: "Retry" });
  const wasOnline = onlineManager.isOnline();
  try {
    onlineManager.setOnline(false);
    await userEvent.click(button);
    expect(page.calls.history).toBe(1);
    expect(screen.getByText(HISTORY_FAILED)).toBeVisible();
    expect(button).toHaveFocus();
    page.broken.clear();
    onlineManager.setOnline(true);
    await waitFor(() => {
      expect(button).not.toBeInTheDocument();
    });
  } finally {
    onlineManager.setOnline(wasOnline);
  }
});
