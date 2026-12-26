import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { useReopenTabState } from "../section-verdict-control/use-reopen-tab-state";

type ReopenTabState = ReturnType<typeof useReopenTabState>;

const useReopenTabStateMock = vi.fn<() => ReopenTabState>();

vi.mock("../section-verdict-control/use-reopen-tab-state", () => ({
  useReopenTabState: () => useReopenTabStateMock(),
}));

import { ReopenTab } from "../reopen-tab";

function state(isPending: boolean): ReopenTabState {
  return {
    filter: "pending" as const,
    setFilter: vi.fn(),
    search: "",
    setSearch: vi.fn(),
    requests: [],
    listQuery: {
      isPending,
      isError: false,
      error: null,
    },
    respondingId: null,
    note: "",
    isSaving: false,
    pendingDecision: undefined,
    onNoteChange: vi.fn(),
    startRespond: vi.fn(),
    cancelRespond: vi.fn(),
    respond: vi.fn(),
  } as unknown as ReopenTabState;
}

describe("ReopenTab loading semantics", () => {
  it("exposes the initial request query as a busy status", () => {
    useReopenTabStateMock.mockReturnValue(state(true));
    render(<ReopenTab timeZone="Europe/Moscow" />);

    expect(screen.getByRole("status", { name: "Loading reopen requests" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("does not retain the busy marker for the empty result", () => {
    useReopenTabStateMock.mockReturnValue(state(false));
    render(<ReopenTab timeZone="Europe/Moscow" />);

    expect(screen.getByText("No pending reopen requests.")).toBeInTheDocument();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it("counts the default «Pending» scope as an applied filter", () => {
    // The scope is restrictive from the first paint: decided requests are
    // hidden, so the badge must not read as «no filters».
    useReopenTabStateMock.mockReturnValue(state(false));
    render(<ReopenTab timeZone="Europe/Moscow" />);

    expect(screen.getByRole("button", { name: "Filters (1)" })).toBeInTheDocument();
  });
});
