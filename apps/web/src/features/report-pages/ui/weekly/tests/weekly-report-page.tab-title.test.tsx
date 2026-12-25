// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import { makeWeeklyReportData } from "./weekly-report-page-harness";

describe("WeeklyReportPage: tab title", () => {
  beforeEach(() => {
    document.title = "";
  });

  // Without the prop it is the head route that renders the page on its own.
  it.each([
    [undefined, "Department report"],
    ["headReport", "Department report"],
    ["report", "Summary report"],
    ["latest", "Current report"],
  ] as const)("names the tab for titlePage=%s", async (titlePage, name) => {
    renderWeeklyReportPage(makeWeeklyReportData("published"), { titlePage });

    await waitFor(() => {
      expect(document.title).toMatch(new RegExp(`^Week 16, .+ · ${name} · `, "u"));
    });
  });
});
