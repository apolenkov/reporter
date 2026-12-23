import { act, fireEvent, render as rtlRender, screen } from "@testing-library/react";
import { type ReactElement, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { buildSectionSlideModel } from "../../model/section-slide-model/section-slide-model";
import { StatusSlideDeck } from "./status-slide-deck";
import { item, makeSection, STABLE_ID } from "./status-slide-deck.fixtures";

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: SdlcTooltipProvider });
}

describe("StatusSlideDeck — by-product grid article", () => {
  // A modified arrow belongs to the browser/AT; the deck must not page on it
  // and must leave the event unprevented.
  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }])(
    "leaves a modified arrow key to the browser and AT: %o",
    (modifier) => {
      const slide = buildSectionSlideModel(makeSection({ items: [item()] }));
      const onSelect = vi.fn();
      render(
        <StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={onSelect} mode="lead" />,
      );
      const deck = screen.getByTestId("lead-slides-deck");

      for (const key of ["ArrowRight", "ArrowLeft"]) {
        const event = new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...modifier,
        });
        fireEvent(deck, event);
        expect(event.defaultPrevented).toBe(false);
      }
      expect(onSelect).not.toHaveBeenCalled();
    },
  );

  it("shows the empty state when there are no slides", () => {
    render(<StatusSlideDeck slides={[]} selectedIndex={0} onSelect={vi.fn()} mode="head" />);
    expect(screen.getByText("No slides available")).toBeInTheDocument();
  });

  it("emits no selection index on an empty deck", () => {
    const onSelect = vi.fn();
    render(<StatusSlideDeck slides={[]} selectedIndex={0} onSelect={onSelect} mode="lead" />);
    const deck = screen.getByTestId("lead-slides-deck");

    fireEvent.keyDown(deck, { key: "ArrowRight" });
    fireEvent.keyDown(deck, { key: "ArrowLeft" });

    expect(onSelect).not.toHaveBeenCalled();
  });

  it("passes row activation through the lead deck", () => {
    const slide = buildSectionSlideModel(makeSection({ items: [item({ stableId: STABLE_ID })] }));
    const onRowActivate = vi.fn();
    render(
      <StatusSlideDeck
        slides={[slide]}
        selectedIndex={0}
        onSelect={vi.fn()}
        mode="lead"
        onRowActivate={onRowActivate}
      />,
    );

    fireEvent.doubleClick(
      screen.getByRole("button", {
        name: "own item: expand full details for In progress",
      }),
    );

    expect(onRowActivate).toHaveBeenCalledWith({
      kind: "item",
      stableId: STABLE_ID,
    });
  });

  it("does not pass row activation through the head deck", () => {
    const slide = buildSectionSlideModel(makeSection({ items: [item({ stableId: STABLE_ID })] }));
    const onRowActivate = vi.fn();
    render(
      <StatusSlideDeck
        slides={[slide]}
        selectedIndex={0}
        onSelect={vi.fn()}
        mode="head"
        onRowActivate={onRowActivate}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Edit In progress: own item" }),
    ).not.toBeInTheDocument();
    fireEvent.doubleClick(screen.getByText("own item"));
    expect(onRowActivate).not.toHaveBeenCalled();
  });

  describe("fullscreen overlay state during slide navigation", () => {
    function setFullscreenElement(el: Element | null) {
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        value: el,
      });
    }

    afterEach(() => {
      setFullscreenElement(null);
    });

    it("keeps the overlay active after navigation while fullscreenElement remains set", () => {
      const slideA = buildSectionSlideModel(makeSection({ items: [item()] }));
      const slideB = buildSectionSlideModel(
        makeSection({ reportSectionId: "sec-2", authorName: "Петров М.К." }),
      );

      // Feed onSelect back into the controlled selectedIndex prop so the key
      // event changes the rendered slide during this component test.
      function ControlledDeck() {
        const [selectedIndex, setSelectedIndex] = useState(0);
        return (
          <StatusSlideDeck
            slides={[slideA, slideB]}
            selectedIndex={selectedIndex}
            onSelect={setSelectedIndex}
            mode="head"
          />
        );
      }

      render(<ControlledDeck />);

      // jsdom lacks requestFullscreen, so set its observable document state
      // and dispatch the event consumed by the deck hook.
      const deck = screen.getByTestId("head-slides-deck");
      const frame = deck.querySelector('[tabindex="-1"]');
      expect(frame).not.toBeNull();
      act(() => {
        setFullscreenElement(frame);
        document.dispatchEvent(new Event("fullscreenchange"));
      });
      expect(screen.getAllByRole("button", { name: "Exit fullscreen" })).toHaveLength(2);

      fireEvent.keyDown(deck, { key: "ArrowRight" });

      // The overlay follows the mocked fullscreen state across the controlled
      // slide change. Native Fullscreen API persistence is browser-owned.
      expect(screen.getAllByRole("button", { name: "Exit fullscreen" })).toHaveLength(2);
    });
  });
});
