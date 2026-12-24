// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SlideSkeleton } from "./slide-skeleton";

describe("SlideSkeleton", () => {
  it.each(["fullscreen", "none"] as const)("matches the deck toolbar %s", (toolbar) => {
    render(<SlideSkeleton toolbar={toolbar} />);

    expect(screen.queryByTestId("slide-skeleton-fullscreen") !== null).toBe(
      toolbar === "fullscreen",
    );
  });

  it("exposes the loading status region with busy state and label", () => {
    render(<SlideSkeleton toolbar="fullscreen" />);

    const status = screen.getByRole("status", { name: "Loading slides" });
    expect(status).toHaveAttribute("aria-busy", "true");
  });

  it("reserves the frame of the meeting slide at its scene proportions", () => {
    render(<SlideSkeleton toolbar="fullscreen" />);

    expect(screen.getByTestId("slide-skeleton-scene")).toHaveClass("@container", "min-w-0");
    expect(screen.getByTestId("slide-skeleton-article")).toHaveClass("@5xl:min-h-[52.7778cqw]");
    expect(screen.getAllByTestId("slide-skeleton-column")).toHaveLength(3);
    expect(screen.getByTestId("slide-skeleton")).toHaveAttribute(
      "data-layout-key",
      "status-slide-deck",
    );
    expect(screen.getByTestId("slide-skeleton-article")).toHaveAttribute(
      "data-layout-key",
      "slide-article",
    );
  });

  it("reserves the strip of slide cards in the full-width skeleton layout", () => {
    const { container } = render(<SlideSkeleton toolbar="fullscreen" />);

    expect(screen.getByTestId("slide-skeleton-strip")).toBeVisible();
    expect(container.innerHTML).not.toContain("lg:grid-cols-[minmax(13.75rem,18.75rem)_1fr]");
    const cardLines = screen
      .getByTestId("slide-skeleton-strip")
      .querySelectorAll('[data-slot="skeleton"]');
    expect(cardLines[0]).toHaveClass("h-5");
    expect(cardLines[1]).toHaveClass("h-4");
    expect(cardLines[2]).toHaveClass("h-4");
  });

  it("can be composed without adding a nested status region", () => {
    render(<SlideSkeleton announce={false} toolbar="fullscreen" />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-skeleton")).not.toHaveAttribute("aria-busy");
  });
});
