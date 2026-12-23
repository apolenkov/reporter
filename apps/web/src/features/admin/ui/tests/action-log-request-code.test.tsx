// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AdminActionLogEvent } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { ActionLogSkeleton } from "../action-log-skeleton";
import { ActionLogTab } from "../action-log-tab";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const EVENT: AdminActionLogEvent = {
  id: "action-1",
  createdAt: "2026-08-14T10:15:30.000Z",
  userId: "user-1",
  role: "admin",
  procedure: "admin.saveUser",
  targetId: "target-1",
  status: "success",
  reason: null,
  ip: "127.0.0.1",
  correlationId: "request-code-123",
  durationMs: 12,
};

interface ListInput {
  readonly query?: string | undefined;
}

function renderTab(listQuery: (input: ListInput) => Promise<unknown>) {
  const { proxy } = createMockTRPC([{ path: ["admin", "actionLog", "list"], query: listQuery }]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  return render(<ActionLogTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });
}

describe("Action Log request code", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows five columns and keeps the request code only in details with copy", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn<(value: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderTab(() => Promise.resolve({ items: [EVENT], nextCursor: null }));

    const table = await screen.findByRole("region", { name: "Action log table" });
    expect(within(table).getAllByRole("columnheader")).toHaveLength(5);
    expect(within(table).queryByRole("columnheader", { name: "Reference" })).toBeNull();
    expect(within(table).queryByText("request-code-123")).toBeNull();
    const row = within(table).getByText("Saved user").closest("tr");
    if (!(row instanceof HTMLElement)) throw new TypeError("Action row missing");
    expect(row.querySelectorAll("td")).toHaveLength(5);

    await user.click(screen.getByRole("button", { name: "Details: show" }));
    const details = screen.getByRole("region", { name: "Action details for action-1" });
    expect(within(details).getByText("request-code-123")).toBeInTheDocument();
    const copy = within(details).getByRole("button", {
      name: "Copy reference id request-code-123",
    });
    await user.click(copy);

    expect(writeText).toHaveBeenCalledWith("request-code-123");
    expect(copy).toHaveAccessibleName("Copied: reference id request-code-123");
    expect(screen.getAllByRole("status").some((status) => status.textContent === "Copied")).toBe(
      true,
    );
  });

  it("still queries the server for a request code typed in search", async () => {
    const listQuery = vi.fn((input: ListInput) =>
      Promise.resolve({
        items: input.query === undefined || input.query === EVENT.correlationId ? [EVENT] : [],
        nextCursor: null,
      }),
    );
    renderTab(listQuery);
    const user = userEvent.setup();

    await screen.findByText("Saved user");
    await user.type(
      screen.getByRole("searchbox", { name: "Search action log" }),
      EVENT.correlationId,
    );

    await waitFor(
      () => {
        expect(listQuery).toHaveBeenLastCalledWith(
          expect.objectContaining({ query: EVENT.correlationId }),
        );
      },
      { timeout: 1500 },
    );
    expect(await screen.findByText("Saved user")).toBeInTheDocument();
  });

  it("mirrors five columns in the loading skeleton", () => {
    render(<ActionLogSkeleton />);

    const skeleton = screen.getByTestId("action-log-skeleton");
    expect(skeleton.children).toHaveLength(3);
    for (const row of Array.from(skeleton.children)) {
      expect(row.children).toHaveLength(5);
    }
  });
});
