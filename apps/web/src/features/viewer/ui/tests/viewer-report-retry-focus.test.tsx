// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import {
  makeWeeklyReportData,
  REPORT_ID,
} from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { ViewerReportShell } from "../viewer-report-shell";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => `/reports/${REPORT_ID}`,
  useSearchParams: () => new URLSearchParams(),
}));

function reportRetryFixture(offline = true) {
  const gate = Promise.withResolvers();
  const connection = { offline, paused: false };
  const report = makeWeeklyReportData("published");
  const read = vi.fn(() => {
    if (connection.offline) return Promise.reject(new Error("offline"));
    return connection.paused ? gate.promise.then(() => report) : Promise.resolve(report);
  });
  const { proxy } = createMockTRPC([
    { path: ["weeklyReport", "get"], query: read },
    { path: ["reports", "compiledHistory"], query: { entries: [], truncated: false } },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
    { path: ["archive", "archiveReport"], mutation: true },
    { path: ["archive", "unarchiveReport"], mutation: true },
    { path: ["pdfExport", "request"], mutation: true },
    { path: ["pdfExport", "status"], query: null },
    { path: ["review", "acknowledgements"], queryByInput: () => [] },
    { path: ["review", "verdict"], mutation: true },
    { path: ["review", "comment"], mutation: true },
    { path: ["review", "deleteComment"], mutation: true },
    { path: ["review", "acknowledge"], mutation: true },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nProvider initialLocale="en">
      <QueryClientProvider client={client}>
        <SessionContext.Provider
          value={{
            user: {
              id: "viewer-test",
              name: "Viewer",
              email: "viewer@example.invalid",
              role: "viewer",
            },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>
            <button type="button">Other control</button>
            <main id="main-content" tabIndex={-1}>
              <ViewerReportShell reportId={REPORT_ID} mode="form" />
            </main>
          </TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  return { connection, read, gate };
}

it("restores keyboard focus to the loaded viewer report heading after Retry", async () => {
  const user = userEvent.setup();
  const { connection, read } = reportRetryFixture();
  const retry = await screen.findByRole("button", { name: "Retry" });
  retry.focus();
  expect(retry).toHaveFocus();
  const failedReads = read.mock.calls.length;
  connection.offline = false;
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });
  const heading = screen.getByRole("heading", { level: 1 });
  expect(read.mock.calls.length).toBeGreaterThan(failedReads);
  expect(heading).toBeInTheDocument();
  expect(heading).toHaveFocus();
});

it("does not move focus on an ordinary successful load", async () => {
  reportRetryFixture(false);
  const other = screen.getByRole("button", { name: "Other control" });
  other.focus();
  await screen.findByRole("heading", { level: 1 });
  expect(other).toHaveFocus();
});

it("does not steal focus when the reader moves to another control while Retry loads", async () => {
  const user = userEvent.setup();
  const { connection, gate, read } = reportRetryFixture();
  const retry = await screen.findByRole("button", { name: "Retry" });
  retry.focus();
  connection.offline = false;
  connection.paused = true;
  const failedReads = read.mock.calls.length;
  await user.keyboard("{Enter}");
  await waitFor(() => {
    expect(read.mock.calls.length).toBeGreaterThan(failedReads);
  });
  const other = screen.getByRole("button", { name: "Other control" });
  other.focus();
  gate.resolve(undefined);
  await screen.findByRole("heading", { level: 1 });
  expect(other).toHaveFocus();
});
