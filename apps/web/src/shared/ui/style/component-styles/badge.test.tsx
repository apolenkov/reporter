import { render, screen } from "@testing-library/react";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { describe, expect, it } from "vitest";

describe("Badge", () => {
  it("keeps the shared pill label shape for every tone", () => {
    render(<Badge tone="blocked">Blocked</Badge>);
    const badge = screen.getByText("Blocked");

    expect(badge).toHaveAttribute("data-slot", "badge");
    expect(badge).toHaveAttribute("data-tone", "blocked");
    expect(badge).toHaveClass(
      "inline-flex",
      "items-center",
      "rounded-[var(--radius-pill)]",
      "px-2.5",
      "py-0.5",
      "text-xs",
      "font-semibold",
      "bg-[var(--color-status-blocked-bg)]",
      "text-[var(--color-destructive)]",
    );
  });

  it("lets a one-off label keep its own surface without a default tone colour", () => {
    render(
      <Badge tone="plain" className="px-2">
        Draft
      </Badge>,
    );
    const badge = screen.getByText("Draft");

    expect(badge).not.toHaveClass("bg-[var(--color-muted)]");
    expect(badge).toHaveClass("px-2");
    expect(badge.className).not.toContain("px-2.5");
  });
});
