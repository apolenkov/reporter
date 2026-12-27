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

  await user.tab();
  expect(first).toHaveFocus();
  await user.tab();
  expect(second).toHaveFocus();
  expect(first).toHaveAttribute("aria-current", "true");
  expect(second).not.toHaveAttribute("aria-current");
  expect(onSelect).not.toHaveBeenCalled();
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ left: 460 }));
});
