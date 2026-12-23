import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SlideStatusBadge } from "./slide-status-badge";

describe("SlideStatusBadge", () => {
  it("renders the worstPill label and the blocked icon for blocked", () => {
    const { container } = render(<SlideStatusBadge status="blocked" labelVariant="worstPill" />);
    expect(screen.getByText("Blockers")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("renders a distinct icon for on-track", () => {
    const { container } = render(<SlideStatusBadge status="on-track" labelVariant="worstPill" />);
    expect(screen.getByText("On track")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it.each(["blocked", "at-risk", "on-track", "empty"] as const)(
    "keeps the %s status readable by word and a distinct icon",
    (status) => {
      const { container } = render(<SlideStatusBadge status={status} labelVariant="screen" />);
      const icon = container.querySelector("svg");
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute("aria-hidden", "true");
      expect(container.querySelectorAll("svg")).toHaveLength(1);
    },
  );

  it("uses different icon shapes for different statuses", () => {
    const shapes = (["blocked", "at-risk", "on-track", "empty"] as const).map((status) => {
      const { container, unmount } = render(
        <SlideStatusBadge status={status} labelVariant="screen" />,
      );
      const markup = container.querySelector("svg")?.outerHTML ?? "";
      unmount();
      return markup;
    });
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it("carries the canonical tone chip classes", () => {
    const { container } = render(<SlideStatusBadge status="at-risk" labelVariant="worstPill" />);
    const badge = container.firstElementChild;
    expect(badge?.className).toContain("bg-[var(--color-chip-at-risk-bg)]");
    expect(badge?.className).toContain("rounded-[var(--radius-pill)]");
  });
});
