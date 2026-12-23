// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadStatusOverview } from "../lead-status-overview-2/lead-status-overview";

vi.mock("../use-lead-form-data/use-lead-form-editor", () => ({
  useLeadFormEditor: () => ({ status: "loading", mode: "overview" }),
}));

function renderLoadingOverview() {
  const { proxy } = createMockTRPC([
    { path: ["reports", "getActive"], query: null },
    { path: ["review", "leadItemComment"], mutation: true },
    {
      path: ["review", "leadItemDiscussion"],
      query: { status: "available", comments: [] },
    },
    { path: ["leadForm", "statusOverview"], query: null },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <SessionContext.Provider
        value={{
          user: null,
          organization: null,
          isLoading: true,
          isAuthenticated: false,
        }}
      >
        <TRPCProxyContext.Provider value={proxy}>
          <LeadStatusOverview />
        </TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
}

describe("LeadStatusOverview loading layout", () => {
  it("keeps the report-page position-width landmark while loading", () => {
    renderLoadingOverview();

    const root = screen.getByRole("status", {
      name: "Loading status overview",
    });
    expect(root).toHaveAttribute("data-layout-key", "report-page");
    expect(root).toHaveAttribute("data-layout-stability", "position-width");
  });

  it("uses the shared placeholder that stops under reduced motion", () => {
    const { container } = renderLoadingOverview();
    // The shared .skeleton class stops its shimmer under prefers-reduced-motion.
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(0);
  });
});
