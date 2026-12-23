import { describe, expect, it } from "vitest";

import {
  buildAttachmentContentDisposition,
  buildReportFileNames,
  sanitizeAttachmentFileName,
} from "./content-disposition.js";
import { formatReportDocumentLabel, isoWeekNumber } from "./report-document-label.js";

const WEEK_52_START = new Date("2026-12-21T00:00:00.000Z");
const WEEK_52_END = new Date("2026-12-27T23:59:59.000Z");

function decodeFilenameStar(header: string): string | null {
  const match = /filename\*=UTF-8''([^;]+)/u.exec(header);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

describe("report document label", () => {
  it("computes ISO week 52 for 21 December 2026", () => {
    expect(isoWeekNumber(WEEK_52_START)).toBe(52);
  });

  it("formats the Russian document label", () => {
    expect(formatReportDocumentLabel("ru", WEEK_52_START, WEEK_52_END)).toBe(
      "Отчёт, неделя 52, 21–27 дек 2026",
    );
  });

  it("formats the English document label", () => {
    expect(formatReportDocumentLabel("en", WEEK_52_START, WEEK_52_END)).toBe(
      "Report, week 52, Dec 21–27 2026",
    );
  });

  it.for([
    ["ru", "2026-11-30", "2026-12-06", "Отчёт, неделя 49, 30 нояб – 6 дек 2026"],
    ["en", "2026-11-30", "2026-12-06", "Report, week 49, Nov 30 – Dec 6 2026"],
    ["ru", "2026-12-28", "2027-01-03", "Отчёт, неделя 53, 28 дек 2026 – 3 янв 2027"],
    ["en", "2026-12-28", "2027-01-03", "Report, week 53, Dec 28 2026 – Jan 3 2027"],
  ] as const)("names both months in %s for %s to %s", ([locale, start, end, expected]) => {
    expect(formatReportDocumentLabel(locale, new Date(start), new Date(end))).toBe(expected);
  });
});

describe("attachment content disposition", () => {
  it("names the Russian PDF by week and dates with an ASCII fallback", () => {
    const names = buildReportFileNames("ru", WEEK_52_START, WEEK_52_END);
    const header = buildAttachmentContentDisposition(names.utf8, names.asciiFallback);

    expect(header).toBe(
      "attachment; filename=\"Report, week 52, Dec 21-27 2026.pdf\"; filename*=UTF-8''%D0%9E%D1%82%D1%87%D1%91%D1%82%2C%20%D0%BD%D0%B5%D0%B4%D0%B5%D0%BB%D1%8F%2052%2C%2021%E2%80%9327%20%D0%B4%D0%B5%D0%BA%202026.pdf",
    );
    expect(decodeFilenameStar(header)).toBe("Отчёт, неделя 52, 21–27 дек 2026.pdf");
  });

  it("names the English PDF by week and dates", () => {
    const names = buildReportFileNames("en", WEEK_52_START, WEEK_52_END);
    const header = buildAttachmentContentDisposition(names.utf8, names.asciiFallback);

    expect(header).toContain('filename="Report, week 52, Dec 21-27 2026.pdf"');
    expect(decodeFilenameStar(header)).toBe("Report, week 52, Dec 21–27 2026.pdf");
  });

  it("keeps Cyrillic, quotes and a line break from breaking the header", () => {
    const header = buildAttachmentContentDisposition('Отчёт "52"\n.pdf');

    expect(header).not.toMatch(/[\r\n]/u);
    expect(header).toContain('filename="_____ \\"52\\" .pdf"');
    expect(decodeFilenameStar(header)).toBe('Отчёт "52" .pdf');
  });

  it("strips control characters and escapes fallback quotes and backslashes", () => {
    expect(sanitizeAttachmentFileName("a\r\nb\u0000c")).toBe("a bc");
    expect(buildAttachmentContentDisposition('a"b\\c.pdf', 'a"b\\c.pdf')).toContain(
      'filename="a\\"b\\\\c.pdf"',
    );
  });
});
