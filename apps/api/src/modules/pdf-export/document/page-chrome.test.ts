import { describe, expect, it } from "vitest";

import { buildPdfFooterHtml, buildPdfHeaderHtml } from "./page-chrome.js";

const START = new Date("2026-12-21T00:00:00.000Z");
const END = new Date("2026-12-27T23:59:59.000Z");

describe("Gotenberg page chrome", () => {
  it("prints the Russian week and dates in the header", () => {
    const html = buildPdfHeaderHtml("ru", START, END);

    expect(html).toContain("Отчёт, неделя 52, 21–27 дек 2026");
    expect(html).toContain("font-size: 9px");
  });

  it("prints the English week and dates in the header", () => {
    expect(buildPdfHeaderHtml("en", START, END)).toContain("Report, week 52, Dec 21–27 2026");
  });

  it.each([
    ["ru", "Страница", "из"],
    ["en", "Page", "of"],
  ] as const)(
    "prints localized %s page numbers through pageNumber and totalPages",
    (locale, word, joiner) => {
      const html = buildPdfFooterHtml(locale);

      expect(html).toContain('class="pageNumber"');
      expect(html).toContain('class="totalPages"');
      expect(html).toContain(word);
      expect(html).toContain(joiner);
    },
  );
});
