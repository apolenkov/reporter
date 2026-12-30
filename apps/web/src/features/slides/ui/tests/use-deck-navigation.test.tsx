// @vitest-environment jsdom

import { fireEvent, render, renderHook } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import {
  PLATFORM,
  portalProduct,
  productsOf,
} from "../../model/product-scope/meeting-slide.fixtures";
import { layoutMeetingSlides } from "../../model/product-scope/meeting-slide-layout";
import { useDeckNavigation } from "../slide-layout/use-deck-navigation";

// Both sets of the picture use one product id: give the first its own key.
const PORTAL_PRODUCT = { ...portalProduct(), key: "deck:portal" };
const SLIDES = layoutMeetingSlides([PORTAL_PRODUCT, ...productsOf(PLATFORM)]);
const keyAt = (index: number) => expectDefined(SLIDES[index]).key;

interface DeckProps {
  readonly slides: typeof SLIDES;
  readonly selectedKey: string | null;
  readonly onSelect: (key: string) => void;
  readonly pageKeys: boolean;
  readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly surfaceRef: RefObject<HTMLDivElement | null>;
}

// One harness for every key test: a field, a dialog, a menu, a combobox with
// its hidden list, an open details with a button and a closed details.
function Deck({ slides, selectedKey, onSelect, pageKeys, rootRef, surfaceRef }: DeckProps) {
  useDeckNavigation({ slides, selectedKey, onSelect, pageKeys, rootRef, surfaceRef });
  return (
    <div ref={rootRef}>
      <input />
      <div role="dialog">
        <button type="button">in dialog</button>
      </div>
      <div role="menu">
        <button type="button">in menu</button>
      </div>
      <button role="combobox" aria-controls="choices" aria-expanded={false} type="button">
        Choose a platform
      </button>
      <ul id="choices" hidden />
      <details open>
        <summary>open</summary>
        <button type="button">in open details</button>
      </details>
      <details>
        <summary>closed</summary>
      </details>
      <div ref={surfaceRef}>slide</div>
    </div>
  );
}

function setup(selected = 1, slides = SLIDES, pageKeys = false) {
  const onSelect = vi.fn();
  const rootRef = createRef<HTMLDivElement>();
  const surfaceRef = createRef<HTMLDivElement>();
  const deck = {
    slides,
    selectedKey: slides[selected]?.key ?? null,
    onSelect,
    pageKeys,
    rootRef,
    surfaceRef,
  };
  const view = render(<Deck {...deck} />);
  return {
    onSelect,
    root: expectDefined(rootRef.current),
    setPageKeys: (next: boolean) => {
      view.rerender(<Deck {...deck} pageKeys={next} />);
    },
    surface: expectDefined(surfaceRef.current),
    view,
  };
}

const press = (target: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  fireEvent(target, event);
  return event;
};

describe("useDeckNavigation keys", () => {
  it.each([
    ["ArrowRight", 2],
    ["ArrowLeft", 0],
    ["Home", 0],
    ["End", 2],
  ] as const)("pages on %s and prevents the default", (key, target) => {
    const { onSelect, root } = setup();

    expect(press(root, { key }).defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(keyAt(target));
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { shiftKey: true }])(
    "leaves a modified paging key to the browser and AT: %o",
    (modifier) => {
      const { onSelect, root } = setup();

      for (const key of ["ArrowRight", "ArrowLeft", "Home", "End"]) {
        expect(press(root, { key, ...modifier }).defaultPrevented).toBe(false);
      }
      expect(onSelect).not.toHaveBeenCalled();
    },
  );

  it("leaves keys inside a field or a dialog alone", () => {
    const { onSelect, root } = setup();

    for (const selector of ["input", '[role="dialog"] button']) {
      const control = expectDefined(root.querySelector(selector));
      expect(press(control, { key: "ArrowRight" }).defaultPrevented).toBe(false);
    }
    expect(onSelect).not.toHaveBeenCalled();
  });

  it.each(["[role=menu] button", "[role=combobox]", "details[open] button"])(
    "leaves keys inside an open %s to the widget",
    (inside) => {
      const { onSelect, root } = setup();
      const control = expectDefined(root.querySelector(inside));

      expect(press(control, { key: "ArrowRight" }).defaultPrevented).toBe(false);
      expect(onSelect).not.toHaveBeenCalled();
    },
  );

  it("pages on keys inside details that is closed", () => {
    const { onSelect, root } = setup();
    const control = expectDefined(root.querySelector("details:not([open]) summary"));

    expect(press(control, { key: "End" }).defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(keyAt(2));
  });

  it("leaves a key that another handler already cancelled alone", () => {
    const { onSelect, surface } = setup();
    const cancel = (event: Event) => {
      event.preventDefault();
    };
    surface.addEventListener("keydown", cancel);

    const event = press(surface, { key: "End" });
    surface.removeEventListener("keydown", cancel);

    expect(event.defaultPrevented).toBe(true);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("ignores a non-keyboard event carrying the keydown name", () => {
    const { onSelect, root } = setup();
    const event = Object.assign(new Event("keydown", { bubbles: true, cancelable: true }), {
      key: "End",
    });
    fireEvent(root, event);
    expect(event.defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("emits nothing on an empty deck", () => {
    const { onSelect, root } = setup(0, []);

    expect(press(root, { key: "End" }).defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("useDeckNavigation pageKeys", () => {
  it("takes each document key once when pageKeys is on", () => {
    const { onSelect, setPageKeys, view } = setup(1, SLIDES, true);
    setPageKeys(true); // a re-render must not stack a second handler on the document

    expect(press(document.body, { key: "ArrowRight" }).defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(keyAt(2));
    view.unmount(); // a handler left on the shared document would leak into other tests
  });

  it("keeps keys outside the root to the page when pageKeys is off", () => {
    const { onSelect } = setup();

    expect(press(document.body, { key: "End" }).defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("takes the handler off the document when pageKeys turns off", () => {
    const { onSelect, root, setPageKeys } = setup(1, SLIDES, true);
    setPageKeys(false);

    expect(press(document.body, { key: "End" }).defaultPrevented).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
    expect(press(root, { key: "End" }).defaultPrevented).toBe(true);
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(keyAt(2));
  });

  it("drops the document handler when the deck unmounts", () => {
    const { onSelect, view } = setup(1, SLIDES, true);
    press(document.body, { key: "ArrowRight" });
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(keyAt(2));

    view.unmount();
    expect(press(document.body, { key: "End" }).defaultPrevented).toBe(false);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

const swipe = (surface: Element, [fromX, fromY]: number[], [toX, toY]: number[]) => {
  const start = { clientX: fromX, clientY: fromY };
  fireEvent.touchStart(surface, { touches: [start], changedTouches: [start] });
  fireEvent.touchEnd(surface, { changedTouches: [{ clientX: toX, clientY: toY }] });
};

describe("useDeckNavigation swipe", () => {
  it("moves one slide on a sideways swipe", () => {
    const { onSelect, surface } = setup();

    swipe(surface, [300, 200], [200, 220]);
    expect(onSelect).toHaveBeenLastCalledWith(keyAt(2));
    swipe(surface, [200, 200], [300, 200]);
    expect(onSelect).toHaveBeenLastCalledWith(keyAt(0));
  });

  it("ignores a short and a mostly vertical movement", () => {
    const { onSelect, surface } = setup();

    swipe(surface, [300, 200], [250, 200]);
    swipe(surface, [300, 400], [200, 200]);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe("useDeckNavigation selection", () => {
  const select = (selectedKey: string | null, slides = SLIDES) =>
    renderHook(() =>
      useDeckNavigation({
        slides,
        selectedKey,
        onSelect: vi.fn(),
        rootRef: createRef<HTMLDivElement>(),
        surfaceRef: createRef<HTMLDivElement>(),
      }),
    ).result.current.index;

  it("follows the key, not the position", () => {
    expect(select(keyAt(2))).toBe(2);
    expect(select(keyAt(2), SLIDES.toReversed())).toBe(0);
  });

  it("shows the last part of the product when the selected part is gone", () => {
    const shortened = SLIDES.slice(0, 2);

    expect(select(keyAt(2), shortened)).toBe(1);
  });

  it("shows the first slide when the product is gone or nothing is selected", () => {
    expect(select(keyAt(2), SLIDES.slice(0, 1))).toBe(0);
    expect(select(null)).toBe(0);
  });
});

it("keeps the linked product when refreshed slides move it", () => {
  const select = vi.fn();
  const { result, rerender } = renderHook(
    (slides: typeof SLIDES) =>
      useDeckNavigation({
        slides,
        selectedKey: null,
        slide: { index: 1, select },
        onSelect: vi.fn(),
        rootRef: createRef<HTMLDivElement>(),
        surfaceRef: createRef<HTMLDivElement>(),
      }),
    { initialProps: SLIDES },
  );
  expect(result.current.index).toBe(1);
  rerender(SLIDES.slice(1));
  expect(result.current.index).toBe(0);
  expect(select).toHaveBeenCalledWith(0);
});
