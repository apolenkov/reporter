import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TrendsChangesSkeleton } from "./trends-changes-skeleton";

describe("TrendsChangesSkeleton", () => {
  it("announces loading without the duplicate visible card", () => {
    render(<TrendsChangesSkeleton />);
    const status = screen.getByRole("status", { name: "Loading changes" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("data-testid", "trends-changes-skeleton");
    expect(status).toHaveClass("sr-only");
    expect(status).not.toHaveClass("card-surface");
    expect(status.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
  });

  it("does not invent rows or a second dimensions reservation", () => {
    render(<TrendsChangesSkeleton />);
    const status = screen.getByTestId("trends-changes-skeleton");
    expect(status.querySelector("ul")).toBeNull();
    expect(status.querySelector("table")).toBeNull();
    expect(status.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(0);
  });
});
