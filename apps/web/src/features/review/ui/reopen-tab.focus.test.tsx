// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import type { ReopenRequest } from "./reopen-request-card";
import { ReopenTab } from "./reopen-tab";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const request = (id: string, name: string): ReopenRequest => ({
  id,
  status: "pending",
  reason: `${name} reason`,
  reviewNote: null,
  reviewedAt: null,
  reviewedBy: null,
  createdAt: "2026-04-06T12:00:00.000Z",
  requestedBy: { name, email: `${name.toLowerCase()}@example.com` },
  report: {
    periodStart: "2026-04-06T00:00:00.000Z",
    periodEnd: "2026-04-10T00:00:00.000Z",
    weekLabel: null,
  },
});

async function renderTab(rows = ["Alice", "Bob"]) {
  const listed = {
    items: rows.map((name, index) => request(`r-${index + 1}`, name)),
  };
  const listInputs: unknown[] = [];
  const { proxy, captured } = createMockTRPC([
    {
      path: ["admin", "listReopenRequests"],
      query: (input: unknown) => {
        listInputs.push(input);
        return { items: listed.items, nextCursor: null };
      },
    },
    { path: ["admin", "pendingReopenCount"], query: { count: 2 } },
    { path: ["admin", "respondReopenRequest"], mutation: true },
    { path: ["review", "dashboard"], query: {} },
    { path: ["archive", "list"], query: {} },
    { path: ["weeklyReport", "get"], query: {} },
    { path: ["activity", "live"], query: {} },
    { path: ["reports", "getActive"], query: {} },
    { path: ["leadForm", "byPeriod"], query: {} },
  ]);
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
  render(<ReopenTab timeZone="Europe/Moscow" />, { wrapper });
  const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
  return {
    alice,
    listed,
    listInputs,
    decide: expectDefined(captured["admin.respondReopenRequest"]).mutationFn,
  };
}

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

describe("ReopenTab — address state and filter placement", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("restores the status filter and search from the address and writes changes back", async () => {
    navigation.search = "tab=reopen&reopenFilter=all&reopenSearch=Bob";
    const { listInputs } = await renderTab();

    expect(screen.getByTestId("reopen-search")).toHaveValue("Bob");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    expect(listInputs[0]).toMatchObject({ status: "all", search: "Bob" });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Rejected" }));
    expect(lastQuery().get("reopenFilter")).toBe("rejected");
    expect(lastQuery().get("reopenSearch")).toBe("Bob");

    const search = screen.getByTestId("reopen-search");
    await user.clear(search);
    await user.type(search, "Alice");
    expect(lastQuery().get("reopenFilter")).toBe("rejected");
    expect(lastQuery().get("reopenSearch")).toBe("Alice");
  });

  it("puts the status filter in the header filters panel", async () => {
    const { listInputs } = await renderTab();
    const user = userEvent.setup();

    // The default «Pending» scope already hides decided requests: it counts.
    const toggle = screen.getByRole("button", { name: "Filters (1)" });
    const panel = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
    expect(panel).toContainElement(screen.getByRole("button", { name: "Pending" }));
    expect(listInputs[0]).toMatchObject({ status: "pending" });

    await user.click(screen.getByRole("button", { name: "Approved" }));
    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeInTheDocument();
    expect(lastQuery().get("reopenFilter")).toBe("approved");

    await user.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getByRole("button", { name: "Filters (0)" })).toBeInTheDocument();
  });
});

describe("ReopenTab focus", () => {
  it("keeps the filter inside a two-column grid with 44px targets", async () => {
    await renderTab();

    const pending = screen.getByRole("button", { name: "Pending" });
    expect(pending).toHaveClass("min-h-11", "w-full");
    expect(pending.parentElement).toHaveClass("grid", "grid-cols-2");
  });

  it("returns focus to the same Respond button after Cancel", async () => {
    const { alice } = await renderTab();

    await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
    expect(within(alice).getByRole("textbox")).toHaveFocus();
    await userEvent.click(within(alice).getByRole("button", { name: "Cancel" }));

    expect(within(alice).getByRole("button", { name: "Respond" })).toHaveFocus();
  });

  it.each([
    ["Approve", "approved"],
    ["Reject", "rejected"],
  ] as const)(
    "moves focus to the results region after %s removes the form",
    async (label, decision) => {
      const { alice, decide } = await renderTab();
      decide.mockResolvedValue({ staleAutoClosed: false, decision });

      await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
      await userEvent.click(within(alice).getByRole("button", { name: label }));

      await waitFor(() => {
        expect(screen.getByRole("region", { name: "Reopen requests" })).toHaveFocus();
      });
      expect(within(alice).queryByRole("textbox")).not.toBeInTheDocument();
    },
  );

  it("lands on the visible empty state once the last request is decided", async () => {
    const { alice, listed, decide } = await renderTab(["Alice"]);
    decide.mockImplementation(() => {
      listed.items = [];
      return Promise.resolve({ staleAutoClosed: false, decision: "approved" });
    });

    await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
    await userEvent.click(within(alice).getByRole("button", { name: "Approve" }));

    const region = screen.getByRole("region", { name: "Reopen requests" });
    await waitFor(() => {
      expect(region).toHaveFocus();
    });
    expect(within(region).getByText("No pending reopen requests.")).toBeInTheDocument();
  });
});
