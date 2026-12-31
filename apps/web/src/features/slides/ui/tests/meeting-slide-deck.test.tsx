// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen } from "@testing-library/react";
import postcss from "postcss";
import { type ReactNode, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { compileApp } from "../../../../shared/ui/style/design-css.test-support";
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
const EMPTY_PRODUCT = {
  ...PORTAL_PRODUCT,
  key: "deck:empty",
  title: "Учёт ресурсов",
  status: null,
  counters: { current: 0, risks: 0, blockers: 0 },
  risks: [],
  current: [],
  next: [],
  decisions: [],
  directions: [],
  lines: [],
};
const SLIDES_WITH_EMPTY = layoutMeetingSlides([PORTAL_PRODUCT, EMPTY_PRODUCT]);

function Deck({
  slides = SLIDES,
  children,
}: {
  readonly slides?: readonly MeetingSlide[];
  readonly children?: ReactNode;
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  return (
    <MeetingSlideDeck pageKeys slides={slides} selectedKey={selectedKey} onSelect={setSelectedKey}>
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

const isForcedColorsRule = (rule: postcss.Rule): boolean =>
  rule.parent?.type === "atrule" &&
  rule.parent.name === "media" &&
  rule.parent.params === "(forced-colors: active)";

const collectDecls = (
  rule: postcss.Rule,
): { prop: string; value: string; important: boolean }[] => {
  const decls: { prop: string; value: string; important: boolean }[] = [];
  rule.walkDecls((decl) => {
    decls.push({ prop: decl.prop, value: decl.value, important: Boolean(decl.important) });
  });
  return decls;
};

const isBaseFocusRule = (rule: postcss.Rule): boolean =>
  rule.selector.includes("focus-visible\\:") &&
  (rule.selector.includes("outline-2") ||
    rule.selector.includes("-outline-offset-4") ||
    rule.selector.includes("outline-\\[var\\(--color-primary\\)\\]"));

const collectForcedDecl = (
  rule: postcss.Rule,
  forcedGlobal: { prop: string; value: string; important: boolean }[],
  forcedDeck: { prop: string; value: string; important: boolean }[],
): void => {
  if (rule.selector.includes(":focus-visible:not(#main-content)")) {
    forcedGlobal.push(...collectDecls(rule));
  } else if (rule.selector.includes("forced-colors\\:focus-visible\\:-outline-offset-4\\!")) {
    forcedDeck.push(...collectDecls(rule));
  }
};

const inspectDeckFocusCss = (css: string) => {
  const baseOutline = new Map<string, string>();
  const forcedGlobal: { prop: string; value: string; important: boolean }[] = [];
  const forcedDeck: { prop: string; value: string; important: boolean }[] = [];
  let outlineStyleInitial: string | undefined;

  const root = postcss.parse(css);
  root.walkAtRules("property", (atRule) => {
    if (atRule.params !== "--tw-outline-style") return;
    atRule.walkDecls("initial-value", (decl) => {
      outlineStyleInitial = decl.value;
    });
  });
  root.walkRules((rule) => {
    if (isForcedColorsRule(rule)) {
      collectForcedDecl(rule, forcedGlobal, forcedDeck);
      return;
    }
    if (!isBaseFocusRule(rule)) return;
    for (const decl of collectDecls(rule)) {
      if (!decl.prop.startsWith("--tw-")) baseOutline.set(decl.prop, decl.value);
    }
  });
  return { baseOutline, forcedGlobal, forcedDeck, outlineStyleInitial };
};

describe("MeetingSlideDeck", () => {
  afterEach(() => {
    setShow(null);
  });

  it("shows the empty state and no strip without slides", () => {
    render(<Deck slides={[]} />);

    expect(screen.getByText("No slides available")).toBeInTheDocument();
    expect(screen.getByText(/Return to the week and choose another period/)).toBeVisible();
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

  it("pages immediately but leaves fields, menus and dialogs alone", () => {
    render(
      <Deck>
        <input aria-label="Search" />
        <div role="menu" aria-label="Actions" />
        <div role="dialog" aria-label="Details" />
      </Deck>,
    );
    const active = (index: number) => {
      expect(screen.getByTestId(`slide-card-${String(index)}`)).toHaveAttribute(
        "aria-current",
        "true",
      );
    };
    fireEvent.keyDown(document.body, { key: "ArrowRight" });
    active(1);
    for (const role of ["textbox", "menu", "dialog"]) {
      fireEvent.keyDown(screen.getByRole(role), { key: "End" });
      active(1);
    }
    fireEvent.keyDown(document.body, { key: "End" });
    active(2);
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    active(1);
    fireEvent.keyDown(document.body, { key: "Home" });
    active(0);
  });

  it("clamps a shared slide and replaces the address on navigation", () => {
    const select = vi.fn();
    const requested = 99;
    render(
      <MeetingSlideDeck
        pageKeys
        slides={SLIDES}
        selectedKey={null}
        onSelect={vi.fn()}
        slide={{ index: requested, select }}
      />,
    );
    expect(screen.getByTestId("slide-card-2")).toHaveAttribute("aria-current", "true");
    fireEvent.keyDown(document.body, { key: "ArrowLeft" });
    expect(select).toHaveBeenLastCalledWith(1);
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
    expect(screen.queryByRole("button", { name: /Exit slide show/u })).not.toBeInTheDocument();

    setShow(deck);

    expect(deck).toHaveFocus();
    expect(deck).toHaveClass(
      "focus-visible:outline-2",
      "focus-visible:-outline-offset-4",
      "focus-visible:outline-[var(--color-primary)]",
      "forced-colors:focus-visible:-outline-offset-4!",
    );
    expect(deck).not.toHaveClass("outline-none");
    expect(deck).not.toHaveClass("focus-visible:ring-2");
    expect(screen.queryByTestId("slide-strip")).not.toBeInTheDocument();
    expect(screen.getByText("Slide 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous slide" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("button", { name: /Exit slide show \(Esc\)/u })).toBeVisible();

    fireEvent.keyDown(deck, { key: "ArrowRight" });
    expect(screen.getByText("Slide 2 of 3")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next slide" }));
    expect(screen.getByText("Slide 3 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next slide" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );

    setShow(null);

    expect(screen.getByRole("button", { name: "Show full screen" })).toHaveFocus();
    expect(screen.getByTestId("slide-card-2")).toHaveAttribute("aria-current", "true");
  });

  it("announces the slide on the page and in the show through one region", () => {
    render(<Deck />);
    const region = screen.getByTestId("slide-announcer");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent(`Slide 1 of 3. ${PORTAL_PRODUCT.title}`);

    fireEvent.keyDown(screen.getByTestId("slides-deck"), { key: "ArrowRight" });
    expect(region).toHaveTextContent(/^Slide 2 of 3\. /u);

    setShow(screen.getByTestId("slides-deck"));
    expect(document.querySelectorAll("[aria-live]")).toHaveLength(1);
  });

  it("keeps the arrow keys working after a button reaches the last slide", () => {
    render(<Deck />);
    setShow(screen.getByTestId("slides-deck"));
    const next = screen.getByRole("button", { name: "Next slide" });
    next.focus();

    fireEvent.click(next);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(next).toHaveFocus();
    expect(screen.getByText("Slide 3 of 3")).toBeInTheDocument();

    fireEvent.keyDown(next, { key: "ArrowLeft" });
    expect(screen.getByText("Slide 2 of 3")).toBeInTheDocument();
  });

  it("counts the empty-products closing slide in the strip, the show bar and the keys", () => {
    render(<Deck slides={SLIDES_WITH_EMPTY} />);

    expect(screen.getAllByTestId(/^slide-card-\d+$/u)).toHaveLength(2);
    expect(screen.getByTestId("slide-card-1")).toHaveTextContent("No records this week");
    expect(screen.getByTestId("slide-card-1")).toHaveTextContent("2 of 2");

    fireEvent.keyDown(screen.getByTestId("slides-deck"), { key: "End" });
    expect(screen.getByTestId("slide-announcer")).toHaveTextContent(
      "Slide 2 of 2. No records this week",
    );
    setShow(screen.getByTestId("slides-deck"));
    expect(screen.getByText("Slide 2 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(screen.getByText("Slide 1 of 2")).toBeInTheDocument();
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

  it("compiles an inset focus outline that overrides the unlayered forced-colors offset without overriding Highlight", async () => {
    render(<Deck />);
    const deck = screen.getByTestId("slides-deck");
    setShow(deck);

    const { baseOutline, forcedGlobal, forcedDeck, outlineStyleInitial } = inspectDeckFocusCss(
      await compileApp(Array.from(deck.classList)),
    );

    expect(baseOutline.get("outline-width")).toBe("2px");
    expect(baseOutline.get("outline-style")).toBe("var(--tw-outline-style)");
    expect(outlineStyleInitial).toBe("solid");
    expect(baseOutline.get("outline-offset")).toBe("calc(4px * -1)");
    expect(baseOutline.get("outline-color")).toBe("var(--color-primary)");

    expect(forcedGlobal).toEqual([
      { prop: "outline", value: "2px solid Highlight", important: false },
      { prop: "outline-offset", value: "2px", important: false },
    ]);
    const offsets = forcedDeck.filter((decl) => decl.prop === "outline-offset");
    expect(offsets).toHaveLength(1);
    expect(offsets[0]?.value).toBe("calc(4px * -1)");
    expect(offsets[0]?.important).toBe(true);
    expect(
      forcedDeck.filter(
        (decl) => (decl.prop === "outline" || decl.prop === "outline-color") && decl.important,
      ),
    ).toEqual([]);
  });
});
