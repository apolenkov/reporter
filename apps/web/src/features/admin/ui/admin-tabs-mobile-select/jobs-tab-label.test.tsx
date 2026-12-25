import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

interface CountQueryOptions {
  readonly refetchInterval?: number;
}

interface CountQueryResult {
  readonly data: Readonly<{ count: number }> | undefined;
  readonly error?: Error;
  readonly isError?: boolean;
}

const useQueryMock = vi.fn<(options: CountQueryOptions) => CountQueryResult>();
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: CountQueryOptions) => useQueryMock(options),
}));
vi.mock("../../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    admin: {
      dlqCount: {
        queryOptions: () => ({ queryKey: ["admin", "dlqCount"] }),
      },
      pendingReopenCount: {
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        queryOptions: (_input: unknown, opts: Record<string, unknown>) => ({
          queryKey: ["admin", "pendingReopenCount"],
          ...opts,
        }),
      },
    },
  }),
}));

import { ReopenTabLabel } from "../../../review";
import { JobsTabLabel } from "./jobs-tab-label";

describe("admin tab alert labels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders no visible badge while reopen count is loading", () => {
    useQueryMock.mockReturnValue({ data: undefined });

    render(<ReopenTabLabel />);

    expect(screen.getByText("reopen")).toBeInTheDocument();
    expect(screen.queryByTestId("reopen-tab-count")).not.toBeInTheDocument();
  });

  it("renders no visible badge when reopen count is zero", () => {
    useQueryMock.mockReturnValue({ data: { count: 0 } });

    render(<ReopenTabLabel />);

    expect(screen.getByText("reopen")).toBeInTheDocument();
    expect(screen.queryByTestId("reopen-tab-count")).not.toBeInTheDocument();
  });

  it("renders pending reopen count as an overlay badge", () => {
    useQueryMock.mockReturnValue({ data: { count: 3 } });

    render(<ReopenTabLabel />);

    const count = screen.getByTestId("reopen-tab-count");
    expect(count).toHaveTextContent("3");
    expect(count).toHaveClass("absolute", "left-full", "-top-2");
    expect(count).toHaveClass("bg-[var(--color-muted)]", "text-[var(--color-muted-foreground)]");
    expect(count).not.toHaveClass("bg-[var(--color-destructive)]");
    expect(count).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("3 pending reopen requests")).toHaveClass("sr-only");
  });

  it("renders DLQ count on the Jobs tab and keeps polling", () => {
    useQueryMock.mockReturnValue({ data: { count: 2 } });

    render(<JobsTabLabel />);

    const count = screen.getByTestId("jobs-tab-count");
    expect(screen.getByText("jobs")).toBeInTheDocument();
    expect(count).toHaveTextContent("2");
    expect(count).toHaveClass("absolute", "left-full", "-top-2");
    expect(count).toHaveClass(
      "bg-[var(--color-destructive)]",
      "text-[var(--color-destructive-foreground)]",
    );
    expect(screen.getByText("2 failed jobs in DLQ")).toHaveClass("sr-only");

    expect(useQueryMock.mock.calls.at(-1)?.[0].refetchInterval).toBe(30_000);
  });

  it("caps large tab counts without growing the tab", () => {
    useQueryMock.mockReturnValue({ data: { count: 142 } });

    render(<JobsTabLabel />);

    const count = screen.getByTestId("jobs-tab-count");
    expect(count).toHaveTextContent("99+");
    expect(count).toHaveClass("absolute");
    expect(screen.getByText("142 failed jobs in DLQ")).toHaveClass("sr-only");
  });

  it("distinguishes unavailable operational counts from zero", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {
      /* expected client error telemetry */
    });
    useQueryMock.mockReturnValue({
      data: undefined,
      error: new Error("unavailable"),
      isError: true,
    });

    const reopen = render(<ReopenTabLabel />);
    expect(screen.getByTestId("reopen-tab-count")).toHaveTextContent("!");
    expect(screen.getByTestId("reopen-tab-count")).toHaveClass("bg-[var(--color-destructive)]");
    expect(screen.getByText("Pending reopen count unavailable")).toHaveClass("sr-only");
    reopen.unmount();

    render(<JobsTabLabel />);
    expect(screen.getByTestId("jobs-tab-count")).toHaveTextContent("!");
    expect(screen.getByText("Failed job count unavailable")).toHaveClass("sr-only");
    errorSpy.mockRestore();
  });
});
