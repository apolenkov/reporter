// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SlideSkeleton } from "./slide-skeleton";

describe("SlideSkeleton", () => {
  it.each([
    ["head", "fullscreen", "fullscreen"],
    ["lead", "density", "density"],
    ["head", "none", null],
    ["lead", "none", null],
    ["lead", "fullscreen", "fullscreen"],
  ] as const)("matches the %s deck toolbar %s", (mode, toolbar, expected) => {
    render(<SlideSkeleton mode={mode} toolbar={toolbar} />);

    for (const kind of ["density", "fullscreen"] as const) {
      expect(screen.queryByTestId(`slide-skeleton-${kind}`) !== null).toBe(kind === expected);
    }
  });

  it("exposes the loading status region with busy state and label", () => {
    render(<SlideSkeleton mode="head" toolbar="fullscreen" />);

    const status = screen.getByRole("status", { name: "Loading slides" });
    expect(status).toHaveAttribute("aria-busy", "true");
  });

  it("reserves the frame of the meeting slide at its scene proportions", () => {
    render(<SlideSkeleton mode="head" toolbar="fullscreen" />);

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

  it("renders the head selector in the full-width skeleton layout", () => {
    const { container } = render(<SlideSkeleton mode="head" toolbar="fullscreen" />);

    expect(screen.getByTestId("slide-skeleton-head-carousel")).toBeVisible();
    expect(screen.queryByTestId("slide-skeleton-lead-carousel")).toBeNull();
    expect(container.innerHTML).not.toContain("lg:grid-cols-[minmax(13.75rem,18.75rem)_1fr]");
    const selectorLines = screen
      .getByTestId("slide-skeleton-head-carousel")
      .querySelectorAll('[data-slot="skeleton"]');
    expect(selectorLines[0]).toHaveClass("h-5");
    expect(selectorLines[1]).toHaveClass("h-4");
    expect(selectorLines[2]).toHaveClass("h-4");
  });

  it("renders lead carousel controls instead of head selector cards", () => {
    render(<SlideSkeleton mode="lead" toolbar="density" />);

    expect(screen.getByTestId("slide-skeleton-lead-carousel")).toBeVisible();
    expect(screen.queryByTestId("slide-skeleton-head-carousel")).toBeNull();
  });

  it("can be composed without adding a nested status region", () => {
    render(<SlideSkeleton announce={false} toolbar="fullscreen" />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-skeleton")).not.toHaveAttribute("aria-busy");
  });
});
