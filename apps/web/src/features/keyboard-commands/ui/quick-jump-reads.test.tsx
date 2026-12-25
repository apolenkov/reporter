// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeTRPCProxy } from "../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { KeyboardCommandsProvider } from "./keyboard-commands-provider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/head/dashboard",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("../../../shared/lib/auth/session-provider", () => ({
  useSession: () => ({ user: { id: "u1", role: "head" } }),
}));

describe("quick jump reads", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers the current report off its screen and reads the weeks only when opened", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => new Promise<Response>(() => undefined));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const trpc = makeTRPCProxy(client);
    client.setQueryData(trpc.weeklyReport.get.queryKey({}), {
      status: "active",
      reportId: "r1",
      portfolioOverview: [{ productId: "p1", productName: "Atlas" }],
      leadSections: [{ authorId: "l1", authorName: "Alex", projects: [] }],
    } as unknown as WeeklyReportGetResponse);
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={trpc}>
          <KeyboardCommandsProvider>{null}</KeyboardCommandsProvider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );
    expect(fetchSpy).not.toHaveBeenCalled();

    await user.keyboard("{Control>}k{/Control}");

    expect(await screen.findByRole("option", { name: "Atlas" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Alex" })).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalled();
    });
    const [url] = fetchSpy.mock.calls[0] ?? [];
    const requested = typeof url === "string" ? url : "";
    expect(requested).toContain("reports.compiledHistory");
    expect(requested).not.toContain("weeklyReport.get");
  });

  it.each([
    ["is still loading", () => new Promise<Response>(() => undefined), "Loading…"],
    ["failed to load", () => Promise.reject(new Error("offline")), "The list did not load"],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("says the list %s instead of reporting nothing found", async (_case, answer, text) => {
    vi.spyOn(globalThis, "fetch").mockImplementation(answer);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={makeTRPCProxy(client)}>
          <KeyboardCommandsProvider>{null}</KeyboardCommandsProvider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>,
    );

    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByRole("combobox"), "week 41");

    expect(await screen.findByText(text)).toHaveAttribute("role", "status");
    expect(screen.queryByText("Nothing found")).not.toBeInTheDocument();
  });
});
