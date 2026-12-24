// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PLATFORM,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import {
  layoutMeetingSlides,
  type MeetingSlide,
} from "../../model/product-scope/meeting-slide-layout";
import { MeetingSlideDeck } from "../slide-layout/meeting-slide-deck";

// Both sets of the picture use one product id: give the first its own key.
const PORTAL_PRODUCT = { ...portalProduct(), key: "deck:portal" };
const SLIDES = layoutMeetingSlides([PORTAL_PRODUCT, ...productsOf(PLATFORM)]);

function Deck({
  slides = SLIDES,
  children,
}: {
  readonly slides?: readonly MeetingSlide[];
  readonly children?: ReactNode;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  return (
    <MeetingSlideDeck slides={slides} selectedKey={selectedKey} onSelect={setSelectedKey}>
      {children}
    </MeetingSlideDeck>
  );
}

// jsdom has no Fullscreen API: set what the deck observes and announce it.
function setShow(element: Element | null): void {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: element });
  act(() => {
    document.dispatchEvent(new Event("fullscreenchange"));
  });
}

const recordIds = () =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-record-id]"), (row) => {
    const { recordId } = row.dataset;
    return recordId;
  });

describe("MeetingSlideDeck", () => {
  afterEach(() => {
    setShow(null);
  });

  it("shows the empty state and no strip without slides", () => {
    render(<Deck slides={[]} />);

    expect(screen.getByText("No slides available")).toBeInTheDocument();
    expect(screen.queryByTestId("slide-strip")).not.toBeInTheDocument();
    expect(screen.queryByTestId("meeting-slide")).not.toBeInTheDocument();
  });

  it("shows every record of the slide model exactly once across its slides", () => {
    render(<Deck />);

    const shown = SLIDES.flatMap((_, index) => {
      fireEvent.click(screen.getByTestId(`slide-card-${String(index)}`));
      return recordIds();
    });
    const source = [PORTAL_PRODUCT, ...productsOf(PLATFORM)].flatMap((product) =>
      [...product.risks, ...product.current, ...product.next, ...product.decisions].map(
        (record) => record.id,
      ),
    );
    expect(shown).toHaveLength(source.length);
  });

  it("offers no editing", () => {
    render(<Deck />);

    expect(screen.queryByRole("button", { name: /^Edit/u })).not.toBeInTheDocument();
    fireEvent.doubleClick(screen.getByText(/Внешний API контрагента/u));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the dialog slot inside the element that goes full screen", () => {
    render(
      <Deck>
        <span data-testid="dialog-slot" />
      </Deck>,
    );

    expect(screen.getByTestId("slides-deck")).toContainElement(screen.getByTestId("dialog-slot"));
  });

  it("runs the show with a bar, keeps it across slides and returns the focus", () => {
    render(<Deck />);
    const deck = screen.getByTestId("slides-deck");
    expect(screen.queryByText(/^Slide 1 of/u)).not.toBeInTheDocument();

    setShow(deck);

    expect(deck).toHaveFocus();
    expect(screen.queryByTestId("slide-strip")).not.toBeInTheDocument();
    expect(screen.getByText("Slide 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Exit slide show \(Esc\)/u })).toBeVisible();

    fireEvent.keyDown(deck, { key: "ArrowRight" });
    expect(screen.getByText("Slide 2 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(screen.getByText("Slide 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();

    setShow(null);

    expect(screen.getByRole("button", { name: "Show full screen" })).toHaveFocus();
    expect(screen.getByTestId("slide-card-2")).toHaveAttribute("aria-current", "true");
  });

  it("leaves the show button to a host that owns it", () => {
    render(
      <MeetingSlideDeck
        slides={SLIDES}
        selectedKey={null}
        onSelect={vi.fn()}
        isFullscreen={false}
        onToggle={vi.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Show full screen" })).not.toBeInTheDocument();
  });
});
