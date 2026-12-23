import { describe, expect, it, vi } from "vitest";

import { formatStoredWeekLabel } from "./format-date";

// A Russian page loads one dictionary, so every lookup answers in Russian.
vi.mock("../../../i18n/dictionaries/registry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../i18n/dictionaries/registry")>();
  return { ...actual, loadedDictionary: () => actual.loadedDictionary("ru") };
});

describe("formatStoredWeekLabel with only the Russian dictionary", () => {
  it("still recognizes the English default and keeps a person's own name", () => {
    const week52 = "2026-12-21T00:00:00.000Z";

    expect(formatStoredWeekLabel(week52, "Week 52", "ru")).toBe("Неделя 52");
    expect(formatStoredWeekLabel(week52, "Sprint 12", "ru")).toBe("Sprint 12");
  });
});
