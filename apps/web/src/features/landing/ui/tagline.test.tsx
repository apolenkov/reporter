import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { createTranslatorFor } from "../../../i18n/translate";
import { LANDING_TAGLINE_KEYS } from "./landing-page.constants";
import { Tagline } from "./tagline";

const en = createTranslatorFor("en", "site");
const LANDING_TAGLINES: readonly string[] = LANDING_TAGLINE_KEYS.map((key) => en(key));

afterEach(cleanup);

describe("LANDING_TAGLINES", () => {
  it("has between 4 and 6 phrases", () => {
    expect(LANDING_TAGLINES.length).toBeGreaterThanOrEqual(4);
    expect(LANDING_TAGLINES.length).toBeLessThanOrEqual(6);
  });

  it("has no duplicate phrases", () => {
    const unique = new Set(LANDING_TAGLINES);
    expect(unique.size).toBe(LANDING_TAGLINES.length);
  });
});

describe("Tagline", () => {
  it("redraws a value past the last phrase", () => {
    const draw = vi
      .spyOn(crypto, "getRandomValues")
      .mockReturnValueOnce(new Uint8Array([0xff]))
      .mockReturnValue(new Uint8Array([0x82]));
    try {
      render(<Tagline />);
      expect(screen.getByRole("paragraph").textContent).toBe(LANDING_TAGLINES[2]);
    } finally {
      draw.mockRestore();
    }
  });

  it("renders one of the taglines on mount", () => {
    render(<Tagline />);
    const el = screen.getByRole("paragraph");
    expect(LANDING_TAGLINES).toContain(el.textContent);
  });

  it("renders a plain <p> with its implicit paragraph role, no role override", () => {
    render(<Tagline />);
    const el = screen.getByRole("paragraph");
    expect(el.tagName.toLowerCase()).toBe("p");
    expect(el).not.toHaveAttribute("role");
  });

  it("omits the tagline element entirely when the curated array is empty", async () => {
    // Spec landing-page-hero, "Tagline array is empty (defensive)".
    vi.resetModules();
    vi.doMock("./landing-page.constants", () => ({ LANDING_TAGLINE_KEYS: [] }));
    const { Tagline: EmptyTagline } = await import("./tagline");
    const { container } = render(<EmptyTagline />);
    expect(container).toBeEmptyDOMElement();
    vi.doUnmock("./landing-page.constants");
    vi.resetModules();
  });

  it("keeps the phrase for as long as the page is open", () => {
    vi.useFakeTimers();
    try {
      render(<Tagline />);
      const first = screen.getByRole("paragraph").textContent;
      act(() => {
        vi.advanceTimersByTime(60_000);
      });
      expect(screen.getByRole("paragraph").textContent).toBe(first);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("renders Russian taglines when the active locale is ru", () => {
    const draw = vi.spyOn(crypto, "getRandomValues").mockReturnValue(new Uint8Array([0x00]));
    try {
      render(
        <I18nProvider initialLocale="ru">
          <Tagline />
        </I18nProvider>,
      );
      expect(screen.getByRole("paragraph")).toHaveTextContent("Пульс портфеля без лишнего шума.");
    } finally {
      draw.mockRestore();
    }
  });
});
