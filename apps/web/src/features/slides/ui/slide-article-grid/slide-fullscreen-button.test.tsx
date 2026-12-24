// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { SlideFullscreenButton } from "./slide-fullscreen-button";

const noop = vi.fn();

describe("SlideFullscreenButton (presentational)", () => {
  it("names the show in visible text and exposes its state", () => {
    const { rerender } = render(<SlideFullscreenButton isFullscreen={false} onToggle={noop} />);
    const enter = screen.getByRole("button", { name: "Show full screen" });
    expect(enter).toHaveTextContent("Show full screen");
    expect(enter).toHaveAttribute("aria-pressed", "false");

    rerender(<SlideFullscreenButton isFullscreen={true} onToggle={noop} />);
    expect(screen.getByRole("button", { name: "Exit fullscreen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("calls onToggle exactly once when clicked", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(<SlideFullscreenButton isFullscreen={false} onToggle={onToggle} />);

    await user.click(screen.getByRole("button", { name: "Show full screen" }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("floating variant self-gates: renders nothing unless fullscreen", () => {
    const { rerender, container } = render(
      <SlideFullscreenButton isFullscreen={false} onToggle={noop} variant="floating" />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<SlideFullscreenButton isFullscreen={true} onToggle={noop} variant="floating" />);
    expect(screen.getByRole("button", { name: "Exit fullscreen" })).toBeInTheDocument();
  });
});
