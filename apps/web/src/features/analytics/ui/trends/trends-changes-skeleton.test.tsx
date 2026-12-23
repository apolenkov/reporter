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
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
  });
});
