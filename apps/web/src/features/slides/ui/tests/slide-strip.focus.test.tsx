// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import {
  PLATFORM,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { SlideStrip } from "../slide-strip";

const slides = layoutMeetingSlides([
  { ...portalProduct(), key: "deck:visible" },
  ...productsOf(PLATFORM),
]);

// jsdom does not track input modality for :focus-visible.
function mockFocusVisible(card: HTMLElement, keyboard: boolean): void {
  const matches = card.matches.bind(card);
  vi.spyOn(card, "matches").mockImplementation((selector) =>
    selector === ":focus-visible" ? keyboard : matches(selector),
  );
}

it("scrolls an offscreen focused slide card into the strip without selecting it", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<SlideStrip slides={slides} selectedIndex={0} onSelect={onSelect} />);
  const viewport = screen.getByTestId("slide-strip");
  const first = screen.getByTestId("slide-card-0");
  const second = screen.getByTestId("slide-card-1");
  const scrollTo = vi.fn();
  Object.defineProperty(viewport, "scrollTo", { configurable: true, value: scrollTo });
  Object.defineProperty(viewport, "scrollLeft", { configurable: true, value: 40 });
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 80));
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(new DOMRect(110, 0, 165, 80));
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue(new DOMRect(520, 0, 165, 80));

  mockFocusVisible(second, true);
  await user.tab();
  expect(first).toHaveFocus();
  await user.tab();
  expect(second).toHaveFocus();
  expect(first).toHaveAttribute("aria-current", "true");
  expect(second).not.toHaveAttribute("aria-current");
  expect(onSelect).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 460 }));
});

it("keeps a partially visible card under the pointer until click selects it", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  render(<SlideStrip slides={slides} selectedIndex={0} onSelect={onSelect} />);
  const viewport = screen.getByTestId("slide-strip");
  const card = screen.getByTestId("slide-card-1");
  const scrollTo = vi.fn();
  Object.defineProperty(viewport, "scrollTo", { configurable: true, value: scrollTo });
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 80));
  vi.spyOn(card, "getBoundingClientRect").mockReturnValue(new DOMRect(470, 0, 165, 80));
  mockFocusVisible(card, false);
  await user.pointer({ target: card, keys: "[MouseLeft>]" });
  expect(card).toHaveFocus();
  expect(scrollTo).not.toHaveBeenCalled();
  await user.pointer({ keys: "[/MouseLeft]" });
  expect(onSelect).toHaveBeenCalledWith(1);
});

// Strip on slide one with the scroll geometry of the first test mocked; `keyboard`
// is what :focus-visible answers for its cards: true after tabbing, false for a pointer.
function setupStrip(keyboard: boolean) {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  const view = render(<SlideStrip slides={slides} selectedIndex={0} onSelect={onSelect} />);
  const viewport = screen.getByTestId("slide-strip");
  const first = screen.getByTestId("slide-card-0");
  const second = screen.getByTestId("slide-card-1");
  const scrollTo = vi.fn();
  Object.defineProperty(viewport, "scrollTo", { configurable: true, value: scrollTo });
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 80));
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(new DOMRect(110, 0, 165, 80));
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue(new DOMRect(520, 0, 165, 80));
  mockFocusVisible(first, keyboard);
  mockFocusVisible(second, keyboard);
  return { user, onSelect, view, first, second, scrollTo };
}

// A focusable neighbour outside the strip whose focus must never be stolen.
function stripWithNeighbour(selectedIndex: number, onSelect: (index: number) => void) {
  return (
    <>
      <button type="button" data-testid="outside-button">
        Outside
      </button>
      <SlideStrip slides={slides} selectedIndex={selectedIndex} onSelect={onSelect} />
    </>
  );
}

it("moves keyboard focus to the newly selected card so Enter keeps that choice", async () => {
  const { user, onSelect, view, first, second, scrollTo } = setupStrip(true);
  await user.tab();
  expect(first).toHaveFocus();
  expect(scrollTo).not.toHaveBeenCalled();

  // The deck arrow keys selected the second slide; the strip re-renders with focus inside it.
  view.rerender(<SlideStrip slides={slides} selectedIndex={1} onSelect={onSelect} />);
  expect(second).toHaveFocus();
  expect(second).toHaveAttribute("aria-current", "true");
  // The selection change itself must not select anything a second time.
  expect(onSelect).not.toHaveBeenCalled();
  // The strip's own onFocus scrolled the moved focus: exactly one instant scroll, no duplicate.
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith({ left: 420, behavior: "instant" });

  await user.keyboard("{Enter}");
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith(1);
});

it("keeps focus on an element outside the strip when another slide is selected", async () => {
  const user = userEvent.setup();
  const onSelect = vi.fn();
  const view = render(stripWithNeighbour(0, onSelect));
  const outside = screen.getByTestId("outside-button");
  await user.tab();
  expect(outside).toHaveFocus();

  view.rerender(stripWithNeighbour(1, onSelect));
  expect(outside).toHaveFocus();
  expect(screen.getByTestId("slide-card-1")).toHaveAttribute("aria-current", "true");
  expect(onSelect).not.toHaveBeenCalled();
});

it("leaves pointer focus on its card when another slide is selected", async () => {
  const { user, onSelect, view, first, second, scrollTo } = setupStrip(false);
  await user.pointer({ target: first, keys: "[MouseLeft>]" });
  expect(first).toHaveFocus();
  expect(scrollTo).not.toHaveBeenCalled();

  view.rerender(<SlideStrip slides={slides} selectedIndex={1} onSelect={onSelect} />);
  // A pointer-focused card keeps its place: :focus-visible answers false for the pointer.
  expect(first).toHaveFocus();
  expect(second).not.toHaveFocus();
  expect(onSelect).not.toHaveBeenCalled();
  // The plain selection scroll still runs once to the card outside the right edge;
  // behavior stays unpinned because prefers-reduced-motion decides between smooth and auto.
  expect(scrollTo).toHaveBeenCalledTimes(1);
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 420 }));
});
