// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { LeadReportAssistant } from "./lead-report-assistant";
import { LeadReportAssistantStore } from "./lead-report-assistant-store";

describe("assistant availability over a kept answer", () => {
  it("offers the quiet retry when a repeat check fails, keeping the known answer and adding no message", async () => {
    let failing = false;
    let checks = 0;
    const { proxy } = createMockTRPC([
      { path: ["leadForm", "assistant"], mutation: true },
      {
        path: ["ai", "availability"],
        query: () => {
          checks += 1;
          if (failing) throw new Error("Availability refresh failed");
          return { availability: "available" };
        },
      },
    ]);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <SessionContext.Provider
          value={{
            user: { id: "lead-1", name: "Lead", email: "lead@example.test", role: "lead" },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>
            <LeadReportAssistantStore>
              <LeadReportAssistant />
            </LeadReportAssistantStore>
          </TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>,
    );

    const trigger = await screen.findByRole("button", { name: "Open report chat" });
    expect(trigger).toBeEnabled();

    failing = true;
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: [["ai", "availability"]] });
    });

    // The kept answer stays the shown state: the trigger is neither disabled nor re-labelled…
    expect(screen.getByRole("button", { name: "Open report chat" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Report chat unavailable" })).toBeNull();
    // …and the screen grows no second message, only the quiet retry beside the trigger.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/could not be confirmed/)).toBeNull();
    const retry = await screen.findByRole("button", {
      name: "Retry report chat availability check",
    });
    expect(retry).toBeEnabled();

    const before = checks;
    fireEvent.click(retry);
    await waitFor(() => {
      expect(checks).toBeGreaterThan(before);
    });
  });
});
