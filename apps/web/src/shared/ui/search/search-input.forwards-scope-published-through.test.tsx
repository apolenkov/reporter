import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const useQueryMock = vi.fn<(opts: UseQueryOptions) => QueryResult>();
const queryOptionsMock = vi.fn((args: unknown) => ({
  queryKey: ["search", "query", args],
}));
const pushMock = vi.fn();

vi.mock("@tanstack/react-query", () => ({
  useQuery: (opts: { queryKey?: readonly unknown[]; enabled?: boolean }) =>
    useQueryMock(opts),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock("../../lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    search: {
      query: {
        queryOptions: (args: unknown) => queryOptionsMock(args),
      },
    },
  }),
}));

// Default to a non-viewer role so the lead/admin routing assertions hold;
// the viewer cases override it per test.
const useSessionMock = vi.fn(() => ({ user: { role: "head" } }));
vi.mock("../../lib/auth/session-provider", () => ({
  useSession: () => useSessionMock(),
}));

import { SearchInput } from "./search-input";
import {
  ITEM_ID,
  PROJECT_ID,
  type QueryResult,
  REPORT_ID,
  searchState,
  SECTION_ID,
  type UseQueryOptions,
} from "./search-input.fixtures";

describe("SearchInput", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useQueryMock.mockReset();
    queryOptionsMock.mockClear();
    pushMock.mockClear();
    useSessionMock.mockReset();
    useSessionMock.mockReturnValue({ user: { role: "head" } });
    useQueryMock.mockReturnValue(searchState({ data: [] }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('forwards scope="published" through to queryOptions', () => {
    useSessionMock.mockReturnValue({ user: { role: "viewer" } });
    render(<SearchInput scope="published" />);
    const input = screen.getByRole("combobox");
    act(() => {
      fireEvent.change(input, { target: { value: "platform" } });
    });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    const lastQueryOptionsArg = queryOptionsMock.mock.calls.at(-1)?.[0] as
      { scope?: string } | undefined;
    expect(lastQueryOptionsArg?.scope).toBe("published");
  });

  it("badge span has no aria-label attribute", () => {
    useQueryMock.mockReturnValue(
      searchState({
        data: [
          {
            type: "item",
            id: ITEM_ID,
            title: "Test item",
            snippet: "Test <<item>>",
            rank: 0.9,
            projectId: PROJECT_ID,
            reportId: REPORT_ID,
            reportSectionId: SECTION_ID,
            createdAt: "2026-05-06T08:00:00.000Z",
          },
        ],
      }),
    );

    render(<SearchInput scope="mine" />);
    const input = screen.getByRole("combobox");
    act(() => {
      fireEvent.change(input, { target: { value: "test" } });
      fireEvent.focus(input);
    });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    // The badge span has the `inline-flex` class; the snippet may also contain
    // the word "Task" inside a plain <span>, so we narrow by className.
    const allTaskSpans = screen.getAllByText("Task");
    const badgeSpan = allTaskSpans.find((el) =>
      el.className.includes("inline-flex"),
    );
    if (!badgeSpan) throw new Error("badge span not found");
    // Snapshot the badge span in isolation — avoids the locale-dependent date sibling.
    expect(badgeSpan.outerHTML).toMatchInlineSnapshot(
      `"<span class="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">Task</span>"`,
    );
    // Confirm no aria-label is present on the span.
    expect(badgeSpan).not.toHaveAttribute("aria-label");
  });

  it("badge span has class inline-flex and renders badge.label text", () => {
    const hitTypes = [
      { type: "item", expectedLabel: "Task", id: ITEM_ID },
      { type: "project", expectedLabel: "Product", id: PROJECT_ID },
    ] as const;

    for (const { type, expectedLabel, id } of hitTypes) {
      useQueryMock.mockReturnValue(
        searchState({
          data: [
            {
              type,
              id,
              title: `${expectedLabel} title`,
              snippet: `${expectedLabel} <<snippet>>`,
              rank: 0.8,
              projectId: PROJECT_ID,
              reportId: type !== "project" ? REPORT_ID : undefined,
              reportSectionId: type !== "project" ? SECTION_ID : undefined,
              createdAt: "2026-05-06T08:00:00.000Z",
            },
          ],
        }),
      );

      const { unmount } = render(<SearchInput scope="mine" />);
      const input = screen.getByRole("combobox");
      act(() => {
        fireEvent.change(input, { target: { value: "te" } });
        fireEvent.focus(input);
      });
      act(() => {
        vi.advanceTimersByTime(350);
      });

      const allSpans = screen.getAllByText(expectedLabel);
      const badgeSpan = allSpans.find((el) =>
        el.className.includes("inline-flex"),
      );
      if (!badgeSpan)
        throw new Error(`badge span not found for ${expectedLabel}`);
      expect(badgeSpan.tagName).toBe("SPAN");
      expect(badgeSpan.className).toContain("inline-flex");
      unmount();
    }
  });

  it("badge span is first child of its flex container", () => {
    useQueryMock.mockReturnValue(
      searchState({
        data: [
          {
            type: "risk",
            id: ITEM_ID,
            title: "Risk title",
            snippet: "Risk <<snippet>>",
            rank: 0.8,
            projectId: PROJECT_ID,
            reportId: REPORT_ID,
            reportSectionId: SECTION_ID,
            createdAt: "2026-05-06T08:00:00.000Z",
          },
        ],
      }),
    );

    render(<SearchInput scope="mine" />);
    const input = screen.getByRole("combobox");
    act(() => {
      fireEvent.change(input, { target: { value: "ri" } });
      fireEvent.focus(input);
    });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    const allRiskSpans = screen.getAllByText("Risk");
    const badgeSpan = allRiskSpans.find((el) =>
      el.className.includes("inline-flex"),
    );
    if (!badgeSpan) throw new Error("badge span not found");
    const flexContainer = badgeSpan.parentElement;
    expect(flexContainer?.firstElementChild).toBe(badgeSpan);
    expect(flexContainer?.className).toContain("flex");
    expect(flexContainer?.className).toContain("items-center");
    expect(flexContainer?.className).toContain("justify-between");
  });

  it("restores focus to search combobox when Retry ('Try again') is activated", () => {
    const refetchMock = vi.fn();
    useQueryMock.mockReturnValue(
      searchState({
        data: undefined,
        error: new Error("search failed"),
        refetch: refetchMock,
      }),
    );

    render(<SearchInput scope="mine" />);
    const input = screen.getByRole("combobox");
    act(() => {
      fireEvent.change(input, { target: { value: "test" } });
      fireEvent.focus(input);
    });
    act(() => {
      vi.advanceTimersByTime(350);
    });

    const retryButton = screen.getByRole("button", { name: "Try again" });
    expect(retryButton).toBeInTheDocument();

    fireEvent.click(retryButton);

    expect(refetchMock).toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
  });
});
