import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HintTooltip, ReasonTooltip } from "../reason-tooltip";

afterEach(() => vi.useRealTimers());

function makeClipped(element: HTMLElement, axis: "width" | "height" = "width"): void {
  if (axis === "width") {
    Object.defineProperty(element, "scrollWidth", { configurable: true, value: 200 });
    Object.defineProperty(element, "clientWidth", { configurable: true, value: 100 });
  } else {
    Object.defineProperty(element, "scrollHeight", { configurable: true, value: 200 });
    Object.defineProperty(element, "clientHeight", { configurable: true, value: 100 });
  }
}

function clippedHint() {
  return (
    <HintTooltip content="Full text" onlyWhenClipped>
      <span data-testid="hint-trigger">Short</span>
    </HintTooltip>
  );
}

function renderClippedHint() {
  const result = render(clippedHint());
  const trigger = screen.getByTestId("hint-trigger");
  makeClipped(trigger);
  result.rerender(clippedHint());
  return { ...result, trigger };
}

describe("HintTooltip onlyWhenClipped", () => {
  it("keeps an unclipped trigger out of the tab order without a hint", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <HintTooltip content="Full text" onlyWhenClipped>
          <span data-testid="hint-trigger">Short</span>
        </HintTooltip>
        <button type="button">After</button>
      </>,
    );

    const trigger = screen.getByTestId("hint-trigger");
    expect(trigger).not.toHaveAttribute("tabindex");
    screen.getByRole("button", { name: "Before" }).focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
    fireEvent.click(trigger);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens the full text on focus once clipped", async () => {
    const user = userEvent.setup();
    const { trigger } = renderClippedHint();
    expect(trigger).toHaveAttribute("tabindex", "0");

    await user.tab();
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Full text");
  });

  it("opens the full text on touch once clipped", async () => {
    const { trigger } = renderClippedHint();

    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    fireEvent.click(trigger);

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Full text");
  });

  it("treats vertical overflow as clipped", async () => {
    const user = userEvent.setup();
    const { rerender } = render(clippedHint());
    const trigger = screen.getByTestId("hint-trigger");
    makeClipped(trigger, "height");
    rerender(clippedHint());

    await user.tab();
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Full text");
  });

  it("remeasures when ResizeObserver reports a box change", async () => {
    const user = userEvent.setup();
    const callbacks: ResizeObserverCallback[] = [];
    class ResizeObserverMock {
      readonly observe = vi.fn();
      readonly unobserve = vi.fn();
      readonly disconnect = vi.fn();
      constructor(callback: ResizeObserverCallback) {
        callbacks.push(callback);
      }
    }
    vi.stubGlobal("ResizeObserver", ResizeObserverMock);
    try {
      render(
        <HintTooltip content="Full text" onlyWhenClipped>
          <span data-testid="hint-trigger">Short</span>
        </HintTooltip>,
      );
      const trigger = screen.getByTestId("hint-trigger");
      expect(trigger).not.toHaveAttribute("tabindex");
      makeClipped(trigger);
      act(() => {
        for (const callback of callbacks) {
          callback([], {} as ResizeObserver);
        }
      });

      expect(trigger).toHaveAttribute("tabindex", "0");
      await user.tab();
      expect(trigger).toHaveFocus();
      expect(await screen.findByRole("tooltip")).toHaveTextContent("Full text");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("HintTooltip touch", () => {
  it("opens a regular hint on touch", async () => {
    render(
      <HintTooltip content="Full text">
        <span data-testid="hint-trigger">Short</span>
      </HintTooltip>,
    );
    const trigger = screen.getByTestId("hint-trigger");

    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    fireEvent.click(trigger);

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Full text");
  });
});

describe("HintTooltip empty content", () => {
  it("does not open for an empty hint and keeps the same trigger when content appears", async () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <HintTooltip content="">
        <span data-testid="hint-trigger">Short</span>
      </HintTooltip>,
    );
    const trigger = screen.getByTestId("hint-trigger");
    expect(trigger).not.toHaveAttribute("tabindex");

    fireEvent.pointerMove(trigger, { pointerType: "mouse" });
    fireEvent.focus(trigger);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.queryByRole("tooltip")).toBeNull();

    rerender(
      <HintTooltip content="Full text">
        <span data-testid="hint-trigger">Short</span>
      </HintTooltip>,
    );
    expect(screen.getByTestId("hint-trigger")).toBe(trigger);
    vi.useRealTimers();
  });
});

describe("ReasonTooltip touch", () => {
  it("opens the reason on touch for an aria-disabled control", async () => {
    render(
      <TooltipProvider>
        <ReasonTooltip reason="Blocked by a dependency">
          <button type="button" aria-disabled="true">
            Publish
          </button>
        </ReasonTooltip>
      </TooltipProvider>,
    );
    const trigger = screen.getByRole("button", { name: "Publish" });

    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    fireEvent.click(trigger);

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Blocked by a dependency");
  });
});

describe("ReasonTooltip hint", () => {
  it("shows the hint on focus and lets the control act while nothing blocks it", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <TooltipProvider>
        <ReasonTooltip reason={undefined} hint="Move · Alt M">
          <button type="button" onClick={onClick}>
            Move
          </button>
        </ReasonTooltip>
      </TooltipProvider>,
    );

    await user.tab();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Move · Alt M");
    await user.click(screen.getByRole("button", { name: "Move" }));

    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});

describe("tooltip that lost or never had content", () => {
  it("does not open by itself when a hovered fitting text is clipped later", async () => {
    const user = userEvent.setup();
    const { rerender } = render(clippedHint());
    const trigger = screen.getByTestId("hint-trigger");
    await user.hover(trigger);
    await user.unhover(trigger);

    makeClipped(trigger);
    rerender(clippedHint());

    expect(trigger).toHaveAttribute("tabindex", "0");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("does not open by itself when a used control is blocked again", async () => {
    const user = userEvent.setup();
    const control = (reason?: string) => (
      <TooltipProvider delayDuration={0}>
        <ReasonTooltip reason={reason}>
          <button type="button">Edit</button>
        </ReasonTooltip>
      </TooltipProvider>
    );
    const { rerender } = render(control("Saving"));
    await user.hover(screen.getByRole("button", { name: "Edit" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Saving");

    rerender(control());
    await user.unhover(screen.getByRole("button", { name: "Edit" }));
    rerender(control("Locked"));

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
