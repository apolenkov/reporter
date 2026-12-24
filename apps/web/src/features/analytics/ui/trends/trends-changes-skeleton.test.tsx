import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { TrendsChangesSkeleton } from "./trends-changes-skeleton";

describe("TrendsChangesSkeleton", () => {
  it("reserves the changes card frame and announces loading", () => {
    render(<TrendsChangesSkeleton />);

    const status = screen.getByRole("status", { name: "Loading changes" });
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("data-testid", "trends-changes-skeleton");
    expect(status).toHaveClass("card-surface", "p-4", "sm:p-6");
    expect(status.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);
  });

  it("matches the calm loaded block shape instead of inventing change rows", () => {
    render(<TrendsChangesSkeleton />);

    const status = screen.getByTestId("trends-changes-skeleton");
    const lines = Array.from(status.querySelectorAll('[data-slot="skeleton"]'));
    expect(lines).toHaveLength(3);
    expect(lines[0]).toHaveClass("h-7", "mb-3", "w-64");
    expect(lines[1]).toHaveClass("h-5", "mb-3", "w-44");
    expect(lines[2]).toHaveClass("h-5", "w-56");
    expect(status.querySelector("ul")).toBeNull();
  });
});
