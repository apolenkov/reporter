import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ArchiveToggle } from "./archive-toggle";

// The toggle stays a quiet icon-only indicator: switch semantics are preserved,
// while a numeric badge would incorrectly suggest a separate action.
describe("ArchiveToggle", () => {
  it("renders as a quiet indicator with no numeric count text", () => {
    render(<ArchiveToggle checked={false} onChange={vi.fn()} />);
    const btn = screen.getByRole("switch");
    expect(btn).toHaveTextContent("");
  });

  it("is a token-sized icon button with aria-label and matching hint", async () => {
    render(<ArchiveToggle checked={false} onChange={vi.fn()} />);
    const btn = screen.getByRole("switch", {
      name: "Show closed (archived) report periods",
    });
    expect(btn).not.toHaveAttribute("title");
    expect(btn.className).toContain("h-[var(--toolbar-control-h)]");
    expect(btn.className).toContain("w-[var(--toolbar-control-h)]");

    btn.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Show closed (archived) report periods",
    );
  });

  it("is a switch with aria-checked reflecting the checked prop", () => {
    render(<ArchiveToggle checked={true} onChange={vi.fn()} />);
    const btn = screen.getByRole("switch");
    expect(btn).toHaveAttribute("aria-checked", "true");
  });

  it("puts its hint away once pressed, so the period picker below stays reachable", async () => {
    render(<ArchiveToggle checked={false} onChange={vi.fn()} />);
    const toggle = screen.getByRole("switch");
    fireEvent.pointerMove(toggle);
    await screen.findByRole("tooltip");

    fireEvent.click(toggle);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens its hint below, away from the period picker above", async () => {
    render(<ArchiveToggle checked={false} onChange={vi.fn()} />);
    screen.getByRole("switch").focus();
    await screen.findByRole("tooltip");

    expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveAttribute(
      "data-side",
      "bottom",
    );
  });

  it("calls onChange with the toggled value when clicked", () => {
    const onChange = vi.fn();
    render(<ArchiveToggle checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
