// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadStatusOverview } from "./lead-status-overview";

const REPORT_ID = "a0000000-0000-4000-8000-000000000999";
const LOG_TAG = "[leadStatusOverview.load_failed]";
// A malformed id reaches the client as a raw Zod issues array, never prose.
const RAW_ZOD_MESSAGE =
  '[{"origin":"string","code":"invalid_format","format":"uuid","pattern":"/^[0-9a-f]{8}/i"}]';

function refusal(code: string, httpStatus: number): TRPCClientError<never> {
  const error = new TRPCClientError<never>(RAW_ZOD_MESSAGE);
  Object.defineProperty(error, "data", {
    value: { code, httpStatus, requestId: "request-1" },
    configurable: true,
  });
  return error;
}

vi.mock("../use-lead-form-data/use-lead-form-editor", () => ({
  useLeadFormEditor: () => ({ status: "loading", mode: "overview" }),
}));

// Every console.error call, so the suite can count only the overview's own logs.
const consoleError = vi.hoisted(() => vi.fn<(message?: unknown, ...args: unknown[]) => void>());

beforeEach(() => {
  consoleError.mockClear();
  vi.spyOn(console, "error").mockImplementation(consoleError);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function renderOverview(error: TRPCClientError<never>) {
  const { proxy } = createMockTRPC([
    { path: ["reports", "getActive"], query: null },
    { path: ["review", "leadItemComment"], mutation: true },
    { path: ["review", "leadItemDiscussion"], query: { status: "available", comments: [] } },
    {
      path: ["leadForm", "statusOverview"],
      query: () => {
        throw error;
      },
    },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{
          user: {
            id: "lead-1",
            name: "Test Lead",
            email: "lead@example.test",
            role: "lead",
          } as never,
          organization: null,
          isLoading: false,
          isAuthenticated: true,
        }}
      >
        <TRPCProxyContext.Provider value={proxy}>
          <LeadStatusOverview reportId={REPORT_ID} />
        </TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

function overviewLogCalls(): [message?: unknown, ...args: unknown[]][] {
  return consoleError.mock.calls.filter(([message]) => String(message).includes(LOG_TAG));
}

describe("LeadStatusOverview error logging", () => {
  it("an expected refusal (no section that week) does not reach console.error", async () => {
    renderOverview(refusal("NOT_FOUND", 404));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Report not found" }),
    ).toBeVisible();
    expect(overviewLogCalls()).toHaveLength(0);
  });

  it("any other load failure still logs to console.error", async () => {
    renderOverview(refusal("INTERNAL_SERVER_ERROR", 500));

    await screen.findByRole("alert", { name: "Status overview unavailable" });
    await waitFor(() => {
      expect(overviewLogCalls()).toHaveLength(1);
    });
    expect(String(overviewLogCalls()[0]?.[0])).toContain(LOG_TAG);
  });
});
