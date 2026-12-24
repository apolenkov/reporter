import { fireEvent, render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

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
      render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={onSelect} />);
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
    render(<StatusSlideDeck slides={[]} selectedIndex={0} onSelect={vi.fn()} />);
    expect(screen.getByText("No slides available")).toBeInTheDocument();
  });

  it("emits no selection index on an empty deck", () => {
    const onSelect = vi.fn();
    render(<StatusSlideDeck slides={[]} selectedIndex={0} onSelect={onSelect} />);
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
});
