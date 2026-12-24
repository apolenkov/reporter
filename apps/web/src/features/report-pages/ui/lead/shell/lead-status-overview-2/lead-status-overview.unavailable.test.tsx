// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import { describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadStatusOverview } from "./lead-status-overview";

const REPORT_ID = "a0000000-0000-4000-8000-000000000999";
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

function renderUnavailableOverview(
  error: TRPCClientError<never>,
  active: { readonly reportId: string } | null | (() => Promise<unknown>) = null,
) {
  const { proxy } = createMockTRPC([
    { path: ["reports", "getActive"], query: active },
    { path: ["review", "leadItemComment"], mutation: true },
    {
      path: ["review", "leadItemDiscussion"],
      query: { status: "available", comments: [] },
    },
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
  return queryClient;
}

describe("LeadStatusOverview unavailable state", () => {
  it.each([
    ["BAD_REQUEST", 400],
    ["NOT_FOUND", 404],
  ])("leads from a link that opens nothing (%s) to the current report", async (code, status) => {
    renderUnavailableOverview(refusal(code, status));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Report not found" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Current report" })).toHaveAttribute(
      "href",
      "/reporter/report",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.body).not.toHaveTextContent(/pattern|request-1/);
  });

  it("waits for the open week before naming a refused link", async () => {
    const answer = Promise.withResolvers<unknown>();
    const queryClient = renderUnavailableOverview(refusal("NOT_FOUND", 404), () => answer.promise);

    await waitFor(() => {
      expect(
        queryClient
          .getQueryCache()
          .getAll()
          .some((query) => query.state.status === "error"),
      ).toBe(true);
    });
    expect(screen.queryByRole("heading", { name: "Report not found" })).toBeNull();

    act(() => {
      answer.resolve({ reportId: REPORT_ID });
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: "Report section unavailable" }),
    ).toBeVisible();
  });

  it("says that the open week has no section of the lead", async () => {
    renderUnavailableOverview(refusal("NOT_FOUND", 404), { reportId: REPORT_ID });

    expect(
      await screen.findByRole("heading", { level: 1, name: "Report section unavailable" }),
    ).toBeVisible();
    expect(screen.getByText(/You have no section this week/)).toBeInTheDocument();
    // The current report is this page, so the way on is History.
    expect(screen.queryByRole("link", { name: "Current report" })).toBeNull();
    expect(screen.getByRole("link", { name: /history/i })).toHaveAttribute("href", "/reports");
  });

  it("repeats a load that failed on the server", async () => {
    renderUnavailableOverview(refusal("INTERNAL_SERVER_ERROR", 500));

    const alert = await screen.findByRole("alert", { name: "Status overview unavailable" });
    expect(alert).toHaveTextContent("Failed to load status overview. Request code: request-1.");
    expect(alert).not.toHaveTextContent("pattern");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
