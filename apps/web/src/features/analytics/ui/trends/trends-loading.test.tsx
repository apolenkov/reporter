import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AnalyticsTableSkeleton } from "../analytics-table";
import { ComparisonSummarySkeleton } from "../period-comparison.table";

describe("Trends loading announcements", () => {
  it("reserves only one history frame and announces the section once", () => {
    render(<AnalyticsTableSkeleton label="Loading data" summary />);
    const status = screen.getByRole("status", { name: "Loading data" });
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(status.querySelectorAll(".mb-3")).toHaveLength(1);
    expect(status.querySelector("table")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByTestId("trends-changes-skeleton")).toBeNull();
  });

  it("does not invent comparison rows or a second summary", () => {
    render(
      <AnalyticsTableSkeleton
        label="Loading data"
        summary={<ComparisonSummarySkeleton periods={[]} />}
      />,
    );
    const status = screen.getByRole("status");
    expect(status.querySelector("ul")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(status.querySelectorAll(".mb-3")).toHaveLength(1);
    expect(status.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
  });
});
