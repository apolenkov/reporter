import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const useQueryMock = vi.fn();

vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: unknown): unknown => useQueryMock(options) as unknown,
}));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    admin: {
      listPeriodsByState: { queryOptions: () => ({ queryKey: ["admin", "weeks"] }) },
      dlqCount: {
        queryOptions: () => ({ queryKey: ["admin", "dlqCount"] }),
      },
      pendingReopenCount: {
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        queryOptions: (_input: unknown, options: Record<string, unknown>) => ({
          queryKey: ["admin", "pendingReopenCount"],
          ...options,
        }),
      },
    },
  }),
}));

import { ReopenTabLabel } from "../../../review";
import { ADMIN_TABS } from "../../model/admin-tab-dependencies";
import { AdminTabsMobileSelect } from "../admin-tabs-mobile-select/admin-tabs-mobile-select";
import { JobsTabLabel } from "../admin-tabs-mobile-select/jobs-tab-label";

interface QueryOptions {
  readonly queryKey: readonly unknown[];
}

function hasQueryKey(options: unknown): options is QueryOptions {
  return (
    typeof options === "object" &&
    options !== null &&
    "queryKey" in options &&
    Array.isArray(options.queryKey)
  );
}

function countForQuery(options: unknown): number {
  if (!hasQueryKey(options)) return 0;
  return options.queryKey.includes("pendingReopenCount") ? 3 : 2;
}

function queryOptionsCalls(): readonly unknown[] {
  return (useQueryMock.mock.calls as unknown as readonly (readonly [unknown])[]).map(
    ([options]) => options,
  );
}

describe("AdminTabsMobileSelect", () => {
  beforeEach(() => {
    useQueryMock.mockReset();
    useQueryMock.mockReturnValue({ data: { count: 0 } });
  });

  const openPicker = async () => {
    const user = userEvent.setup();
    screen.getByRole("button", { name: /^Admin tab/ }).focus();
    await user.keyboard("{Enter}");
    return user;
  };

  it("exposes every canonical destination in order, in three named groups", async () => {
    render(<AdminTabsMobileSelect activeTab="settings" />);
    expect(screen.getByRole("button", { name: "Admin tab Settings" })).toBeInTheDocument();

    await openPicker();
    const items = screen.getAllByRole("menuitem");

    expect(items.map((item) => item.getAttribute("href"))).toEqual(
      ADMIN_TABS.map((tab) => `/admin?tab=${tab}`),
    );
    expect(
      screen.getAllByRole("group").map((group) => group.getAttribute("aria-labelledby")),
    ).toEqual(["admin-tab-menu-catalog", "admin-tab-menu-reporting", "admin-tab-menu-system"]);
    expect(screen.getByRole("group", { name: "Reporting" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("links an unfinished week to its dated filter and skips completed weeks", async () => {
    const week = {
      id: "older",
      periodStart: new Date("2026-12-21"),
      periodEnd: new Date("2026-12-27"),
      submittedCount: 4,
      totalCount: 10,
    };
    useQueryMock.mockImplementation((options: unknown) =>
      hasQueryKey(options) && options.queryKey.includes("weeks")
        ? { data: { periods: [week, { ...week, id: "done", submittedCount: 10 }] } }
        : { data: { count: 0 } },
    );
    render(<AdminTabsMobileSelect activeTab="users" />);
    await openPicker();
    expect(screen.getByRole("menuitem", { name: "Week 52: 4 of 10 submitted" })).toHaveAttribute(
      "href",
      `/admin?tab=periods&periodsSearch=${encodeURIComponent("Week 52, Dec 21–27, 2026")}`,
    );
    expect(screen.queryByText(/10 of 10 submitted/u)).toBeNull();
  });

  it("moves with the arrow keys and opens a section only on Enter", async () => {
    render(<AdminTabsMobileSelect activeTab="users" />);
    const opened = vi.fn((event: Event) => {
      event.preventDefault();
    });

    const user = await openPicker();
    const groups = screen.getByRole("menuitem", { name: "Groups" });
    groups.addEventListener("click", opened);
    await user.keyboard("{ArrowDown}");
    expect(groups).toHaveFocus();
    expect(opened).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    expect(opened).toHaveBeenCalledOnce();
  });

  it("owns the compact breakpoint and token-driven focus treatment", () => {
    const { container } = render(<AdminTabsMobileSelect activeTab="users" />);

    expect(container.firstElementChild).toHaveClass("flex", "items-center", "gap-2", "xl:hidden");
    expect(screen.getByText("Admin tab")).toHaveClass("sr-only");
    expect(screen.getByRole("button", { name: /^Admin tab/ })).not.toHaveClass("mt-2");
    expect(screen.getByRole("button", { name: /^Admin tab/ })).toHaveClass(
      "min-h-11",
      "focus-visible:ring-2",
      "focus-visible:ring-[var(--color-ring)]",
      "focus-visible:ring-offset-2",
    );
  });

  it("does not repeat an alert on the section it leads to", () => {
    useQueryMock.mockImplementation((options: unknown) => ({
      data: { count: countForQuery(options) },
    }));
    const { rerender } = render(<AdminTabsMobileSelect activeTab="reopen" />);
    expect(screen.queryByTestId("mobile-reopen-tab-count")).not.toBeInTheDocument();
    expect(screen.getByTestId("mobile-jobs-tab-count")).toBeInTheDocument();

    rerender(<AdminTabsMobileSelect activeTab="jobs" />);
    expect(screen.getByTestId("mobile-reopen-tab-count")).toBeInTheDocument();
    expect(screen.queryByTestId("mobile-jobs-tab-count")).not.toBeInTheDocument();
  });

  it("renders no alert navigation when both operational counts are zero", () => {
    render(<AdminTabsMobileSelect activeTab="users" />);

    expect(screen.queryByRole("navigation", { name: "Admin alerts" })).not.toBeInTheDocument();
  });

  it("shows unavailable alerts when either operational count query fails", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {
      /* expected client error telemetry */
    });
    useQueryMock.mockReturnValue({
      data: undefined,
      error: new Error("unavailable"),
      isError: true,
    });

    try {
      render(<AdminTabsMobileSelect activeTab="users" />);

      expect(screen.getByRole("navigation", { name: "Admin alerts" })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /reopen/i })).toHaveAttribute(
        "href",
        "/admin?tab=reopen",
      );
      expect(screen.getByTestId("mobile-reopen-tab-count")).toHaveTextContent(
        "Pending reopen count unavailable",
      );
      expect(screen.getByText("Pending reopen count unavailable")).toHaveClass("max-sm:sr-only");
      expect(screen.getByRole("link", { name: "Failed job count unavailable" })).toHaveAttribute(
        "href",
        "/admin?tab=jobs",
      );
      expect(screen.getByTestId("mobile-jobs-tab-count")).toHaveTextContent(
        "Failed job count unavailable",
      );
      expect(screen.getByText("Failed job count unavailable")).toHaveClass("max-sm:sr-only");
      expect(screen.getAllByText("?")).toHaveLength(2);
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("links both non-zero counts to canonical responsive destinations", () => {
    useQueryMock.mockImplementation((options: unknown) => ({
      data: { count: countForQuery(options) },
    }));

    render(<AdminTabsMobileSelect activeTab="users" />);

    const alerts = screen.getByRole("navigation", { name: "Admin alerts" });
    expect(screen.getByRole("link", { name: /reopen/i })).toHaveAttribute(
      "href",
      "/admin?tab=reopen",
    );
    expect(screen.getByText("3 pending reopen requests")).toHaveClass("max-sm:sr-only");
    expect(screen.getByRole("link", { name: /jobs/i })).toHaveAttribute("href", "/admin?tab=jobs");
    expect(screen.getByText("2 failed jobs in DLQ")).toHaveClass("max-sm:sr-only");
    expect(within(alerts).getByText("2", { exact: true })).toHaveAttribute("aria-hidden", "true");
    for (const link of within(alerts).getAllByRole("link")) {
      expect(link).toHaveClass(
        "focus-visible:ring-2",
        "focus-visible:ring-[var(--color-ring)]",
        "focus-visible:ring-offset-2",
      );
    }
  });

  it("describes one pending reopen request in the visible destination", () => {
    useQueryMock.mockImplementation((options: unknown) => ({
      data: {
        count: hasQueryKey(options) && options.queryKey.includes("pendingReopenCount") ? 1 : 0,
      },
    }));

    render(<AdminTabsMobileSelect activeTab="users" />);

    const link = screen.getByRole("link", {
      name: "1 pending reopen request",
    });
    expect(link).toHaveAttribute("href", "/admin?tab=reopen");
    expect(link).toHaveClass("text-[var(--color-muted-foreground)]");
    expect(link).not.toHaveClass("text-[var(--color-destructive)]");
    expect(within(link).getByText("1 pending reopen request")).toHaveClass("max-sm:sr-only");
    expect(within(link).getByText("1", { exact: true })).toHaveClass("hidden", "max-sm:flex");
  });

  it("describes one failed job in the visible destination", () => {
    useQueryMock.mockImplementation((options: unknown) => ({
      data: {
        count: hasQueryKey(options) && options.queryKey.includes("dlqCount") ? 1 : 0,
      },
    }));

    render(<AdminTabsMobileSelect activeTab="users" />);

    const link = screen.getByRole("link", { name: "1 failed job in DLQ" });
    expect(link).toHaveAttribute("href", "/admin?tab=jobs");
    expect(within(link).getByText("1 failed job in DLQ")).toHaveClass("max-sm:sr-only");
    expect(within(link).getByText("1", { exact: true })).toHaveClass("hidden", "max-sm:flex");
  });

  it("shares operational query identity and refresh semantics with the wide labels", () => {
    useQueryMock.mockReturnValue({ data: { count: 0 } });

    render(<AdminTabsMobileSelect activeTab="users" />);
    const [compactReopen, compactDlq] = queryOptionsCalls();

    useQueryMock.mockClear();
    render(<ReopenTabLabel />);
    const [wideReopen] = queryOptionsCalls();

    useQueryMock.mockClear();
    render(<JobsTabLabel />);
    const [wideDlq] = queryOptionsCalls();

    expect(compactReopen).toMatchObject({
      queryKey: ["admin", "pendingReopenCount"],
      refetchOnWindowFocus: true,
      staleTime: 15_000,
    });
    expect(compactReopen).toEqual(wideReopen);
    expect(compactDlq).toMatchObject({
      queryKey: ["admin", "dlqCount"],
      refetchInterval: 30_000,
    });
    expect(compactDlq).toEqual(wideDlq);
  });
});
