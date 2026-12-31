import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { TrendsSection } from "./trends-section";

const baseProps = {
  headingId: "trend-heading",
  isLoading: false,
  isError: false,
  isRetrying: false,
  onRetry: vi.fn(),
  title: "Status history",
} as const;

describe("TrendsSection", () => {
  it("shows a recoverable error without losing the section heading", () => {
    const onRetry = vi.fn();
    render(
      <TrendsSection {...baseProps} isError onRetry={onRetry}>
        <p>Table data</p>
      </TrendsSection>,
    );

    expect(screen.getByRole("heading", { name: "Status history" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load this trend.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("renders the section as a card surface", () => {
    render(
      <TrendsSection {...baseProps}>
        <p>Table data</p>
      </TrendsSection>,
    );
    // The scroll region inside the table carries the heading name; a second
    // landmark with the same name would fail axe landmark-unique.
    expect(screen.queryByRole("region")).toBeNull();
    expect(screen.getByRole("heading", { name: "Status history" }).closest("section")).toHaveClass(
      "card-surface",
    );
  });

  it("announces loading and renders an explicit empty state", () => {
    const { rerender } = render(
      <TrendsSection {...baseProps} isLoading>
        <p>Table data</p>
      </TrendsSection>,
    );
    const status = screen.getByRole("status", { name: "Loading data" });
    expect(status).toBeVisible();
    expect(screen.getByRole("heading").closest("section")).not.toHaveStyle({ overflow: "clip" });
    expect(status).toHaveClass("@container");
    expect(status.querySelector("td .skeleton")).toBeInTheDocument();
    const skeletonTable = status.querySelector("table");
    expect(skeletonTable).not.toBeNull();
    expect(skeletonTable).toHaveClass("table-fixed");
    expect(skeletonTable?.className).toContain("[--analytics-first-col:");
    expect(skeletonTable?.className).toContain("[--analytics-data-col:");
    expect(skeletonTable?.querySelector("thead th")).toHaveClass("sticky", "left-0");
    expect(skeletonTable?.querySelectorAll("tbody tr").length).toBeGreaterThan(0);

    rerender(
      <TrendsSection {...baseProps} emptyMessage="Two periods are required.">
        <p>Table data</p>
      </TrendsSection>,
    );
    expect(screen.getByText("Two periods are required.")).toBeVisible();
    expect(screen.queryByText("Table data")).not.toBeInTheDocument();
  });

  it("reserves the last measured section height only while new data loads", () => {
    const { rerender } = render(
      <TrendsSection {...baseProps}>
        <p>First range</p>
      </TrendsSection>,
    );
    const section = screen.getByRole("heading").closest("section");
    expect(section).not.toBeNull();
    const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    bounds.mockReturnValue(new DOMRect(0, 0, 320, 812));

    // Observe a completed range before replacing its data with the skeleton.
    rerender(
      <TrendsSection {...baseProps}>
        <p>First range updated</p>
      </TrendsSection>,
    );
    rerender(
      <TrendsSection {...baseProps} isLoading>
        <p>First range updated</p>
      </TrendsSection>,
    );
    expect(section).toHaveStyle({ height: "812px", overflow: "clip" });
    expect(screen.queryByText("First range updated")).not.toBeInTheDocument();

    bounds.mockReturnValue(new DOMRect(0, 0, 640, 812));
    rerender(
      <TrendsSection {...baseProps} isLoading>
        <p>First range updated</p>
      </TrendsSection>,
    );
    expect(section).not.toHaveStyle({ height: "812px", overflow: "clip" });

    rerender(
      <TrendsSection {...baseProps}>
        <p>Second range</p>
      </TrendsSection>,
    );
    expect(section).not.toHaveStyle({ height: "812px", overflow: "clip" });
    expect(screen.getByText("Second range")).toBeVisible();
    bounds.mockRestore();
  });

  it("reserves the summary line and scroll hint around the loading table", () => {
    render(
      <TrendsSection
        {...baseProps}
        isLoading
        skeleton={{ summary: true, hintClassName: "xl:hidden" }}
      >
        <p>Table data</p>
      </TrendsSection>,
    );

    const status = screen.getByRole("status", { name: "Loading data" });
    expect(status.querySelector(".mb-3")).not.toBeNull();
    expect(status.querySelector(".mt-2")).toHaveClass("h-4", "w-40", "xl:hidden");
    expect(status.querySelector("table")).not.toBeNull();
  });
});
