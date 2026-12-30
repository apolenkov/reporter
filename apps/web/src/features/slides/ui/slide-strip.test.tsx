// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { showOnPhone } from "../../../shared/hooks/viewport/show-on-phone.test-support";
import { expectDefined } from "../../../test-utils/expect-defined";
import { PLATFORM, portalProduct, productsOf } from "../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../model/product-scope/meeting-slide-layout";
import { MeetingSlideHeader } from "./slide-row-marks/meeting-slide-header";
import { SlideStrip } from "./slide-strip";

// Both sets of the picture use one product id: give the first its own key.
const PORTAL_PRODUCT = { ...portalProduct(), key: "deck:portal" };
const slides = layoutMeetingSlides([PORTAL_PRODUCT, ...productsOf(PLATFORM)]);

const card = (index: number) => screen.getByTestId(`slide-card-${String(index)}`);

describe("SlideStrip", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("keeps the phone strip to a heading and position while retaining selection", () => {
    showOnPhone();
    const onSelect = vi.fn();
    render(<SlideStrip slides={slides} selectedIndex={0} onSelect={onSelect} />);
    expect(card(1)).toHaveTextContent("2 of 3");
    expect(screen.queryByTestId("slide-card-owner")).not.toBeInTheDocument();
    fireEvent.click(card(1));
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("lists a card per slide, numbered out of all, and logs no duplicate key", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onSelect = vi.fn();
    render(<SlideStrip slides={slides} selectedIndex={0} onSelect={onSelect} />);

    expect(screen.getAllByTestId(/^slide-card-\d+$/u)).toHaveLength(3);
    expect(card(1)).toHaveTextContent("2 of 3");
    expect(card(2)).toHaveTextContent("3 of 3");
    expect(card(0)).toHaveAttribute("aria-current", "true");
    fireEvent.click(card(2));
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(2);
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["directions", "en", "Including linked objects"],
    ["risks", "en", "Status by risks"],
    ["risks", "ru", "Статус по рискам"],
  ] as const)(
    "names the %s scope in %s beside both status labels",
    (statusScope, locale, label) => {
      const first = expectDefined(slides[0]);
      const slide = { ...first, product: { ...first.product, statusScope } };
      render(
        <I18nProvider initialLocale={locale}>
          <SlideStrip slides={[slide]} selectedIndex={0} onSelect={vi.fn()} />
          <MeetingSlideHeader slide={slide} />
        </I18nProvider>,
      );
      expect(screen.getAllByText(label)).toHaveLength(2);
      expect(card(0)).toHaveTextContent(label);
    },
  );

  it("keeps a long unbroken title inside its card", () => {
    const title = "InternalBusinessIntelligencePlatform";
    const long = slides.map((slide) => ({ ...slide, product: { ...slide.product, title } }));
    render(<SlideStrip slides={long} selectedIndex={0} onSelect={vi.fn()} />);
    const word = expectDefined(card(0).querySelector(".whole-word"));
    expect(word).toHaveTextContent(title);
    expect(word.parentElement).toHaveClass("w-full", "wrap-anywhere", "line-clamp-2");
  });

  it("wraps the name to two lines and shows the status by icon and word", () => {
    render(<SlideStrip slides={slides} selectedIndex={0} onSelect={vi.fn()} />);

    const name = expectDefined(card(0).querySelector("span"));
    expect(name).toHaveClass("line-clamp-2");
    expect(name).not.toHaveClass("truncate");
    const status = expectDefined(screen.getAllByTestId("slide-card-status")[0]);
    expect(status).toHaveTextContent("Blockers");
    expect(status.querySelector("svg")).not.toBeNull();
    expect(card(0)).not.toHaveTextContent("%");
  });

  it("names the lead on the card when the slide carries one", () => {
    const owned = slides.map((slide) => ({
      ...slide,
      product: { ...slide.product, owner: "Lipov V." },
    }));
    render(<SlideStrip slides={owned} selectedIndex={0} onSelect={vi.fn()} />);

    expect(screen.getAllByTestId("slide-card-owner")).toHaveLength(3);
  });

  it("restores the offscreen compact selection when the strip remounts", () => {
    const strip = <SlideStrip compact slides={slides} selectedIndex={2} onSelect={vi.fn()} />;
    render(strip).unmount();
    const scroll = vi.fn();
    function measure(root: HTMLDivElement | null) {
      if (!root) return;
      const viewport = screen.getByTestId("slide-strip");
      Object.defineProperty(viewport, "scrollTo", { value: scroll, configurable: true });
      vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 44));
      vi.spyOn(card(2), "getBoundingClientRect").mockReturnValue(new DOMRect(508, 0, 196, 44));
    }
    render(<div ref={measure}>{strip}</div>);
    expect(screen.getByTestId("slide-strip")).toHaveClass("@container");
    expect(card(2).parentElement).toHaveClass("grid", "grid-flow-col");
    expect(card(2)).toHaveClass("min-w-0", "snap-start");
    expect(card(2)).toHaveAttribute("aria-current", "true");
    expect(scroll).toHaveBeenCalledWith({ left: 408, behavior: "smooth" });
  });

  it("keeps an offscreen selected card visible by scrolling only the strip", () => {
    const { rerender } = render(
      <SlideStrip slides={slides} selectedIndex={0} onSelect={vi.fn()} />,
    );
    const viewport = screen.getByTestId("slide-strip");
    const selectedCard = card(1);
    const scrollToMock = vi.fn();
    Object.defineProperty(viewport, "scrollTo", { configurable: true, value: scrollToMock });
    Object.defineProperty(viewport, "scrollLeft", {
      configurable: true,
      value: 40,
      writable: true,
    });
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 400, 0));
    vi.spyOn(selectedCard, "getBoundingClientRect").mockReturnValue(new DOMRect(520, 0, 180, 0));

    rerender(<SlideStrip slides={slides} selectedIndex={1} onSelect={vi.fn()} />);

    expect(card(1)).toHaveAttribute("aria-current", "true");
    expect(scrollToMock).toHaveBeenCalledWith({ left: 460, behavior: "smooth" });
  });
});
