import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { describe, expect, it } from "vitest";

describe("EmptyState size", () => {
  it("keeps the page-level block and its bold title by default", () => {
    render(<EmptyState data-testid="empty" title="Nothing here" />);

    expect(screen.getByTestId("empty")).toHaveClass("py-10", "border-dashed");
    expect(screen.getByText("Nothing here")).toHaveClass("text-base", "font-semibold");
  });

  it("shows a muted one-line note in the compact size", () => {
    render(<EmptyState data-testid="empty" size="compact" title="Nothing here" />);

    expect(screen.getByTestId("empty")).toHaveClass("py-6");
    expect(screen.getByTestId("empty")).not.toHaveClass("border-dashed");
    expect(screen.getByText("Nothing here")).toHaveClass("text-sm", "text-muted-foreground");
    expect(screen.getByText("Nothing here")).not.toHaveClass("font-semibold");
  });
});
