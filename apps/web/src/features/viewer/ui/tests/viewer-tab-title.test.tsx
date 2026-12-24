// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { renderHook } from "@testing-library/react";
import type { WeeklyReportGetResponse } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeWeeklyReportData } from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { useViewerTabTitle } from "../use-status-entry-recovery";

const navigation = vi.hoisted(() => ({
  pathname: "/reports/report-1",
  query: "",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.query),
  useRouter: () => ({ replace: vi.fn() }),
}));

const REPORT: WeeklyReportGetResponse = {
  status: "active",
  ...makeWeeklyReportData("open"),
};

describe("viewer report tab title", () => {
  beforeEach(() => {
    document.title = "";
    navigation.pathname = "/reports/report-1";
    navigation.query = "";
  });

  afterEach(() => {
    document.title = "";
  });

  it("keeps the current report name after the entry marker leaves the address", () => {
    navigation.query = "source=status&recovery=0";
    const { result, rerender } = renderHook(() => useViewerTabTitle(REPORT, "slides"));

    expect(result.current).toBe("latest");
    expect(document.title).toMatch(/^Week 16, .+ · Current report · /u);

    navigation.query = "scope=lead";
    rerender();

    expect(result.current).toBe("latest");
    expect(document.title).toMatch(/^Week 16, .+ · Current report · /u);
  });

  it("names a report opened for its week as the summary report", () => {
    const { result } = renderHook(() => useViewerTabTitle(REPORT, "slides"));

    expect(result.current).toBe("report");
    expect(document.title).toMatch(/^Week 16, .+ · Summary report · /u);
  });

  it("drops the current report name after leaving that report", () => {
    navigation.query = "source=status";
    const { result, rerender } = renderHook(() => useViewerTabTitle(undefined, "form"));

    expect(result.current).toBe("latest");

    navigation.pathname = "/reports/report-2";
    navigation.query = "";
    rerender();

    expect(result.current).toBe("report");
  });
});
