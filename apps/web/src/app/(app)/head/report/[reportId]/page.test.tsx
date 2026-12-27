// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// Stub the shell so the test observes only which `mode` the route resolves and
// passes down (the shell's own behavior is tested separately).
vi.mock("../../../../../features/report-pages", () => ({
  HeadReportShell: ({
    mode,
    reportId,
    authorId,
  }: {
    mode: "form" | "slides";
    reportId: string;
    authorId?: string;
  }) => (
    <div data-testid="shell" data-mode={mode} data-report={reportId} data-author={authorId ?? ""} />
  ),
  WeeklyReportSkeleton: () => <div data-testid="weekly-report-skeleton" />,
}));

import { QueryWrapper } from "../../../../../test-utils/query-wrapper";
import HeadReportByIdPage from "./page";

const REPORT_ID = "a0000000-0000-4000-8000-000000000001";

async function renderPage(
  searchParams: {
    mode?: string | string[];
    authorId?: string | string[];
  },
  reportId = REPORT_ID,
) {
  const ui = await HeadReportByIdPage({
    params: Promise.resolve({ reportId }),
    searchParams: Promise.resolve(searchParams),
  });
  render(ui, { wrapper: QueryWrapper });
  return screen.getByTestId("shell");
}

describe("HeadReportByIdPage — URL → view-mode mapping", () => {
  it("maps ?mode=slides to the slides mode", async () => {
    const shell = await renderPage({ mode: "slides" });
    expect(shell).toHaveAttribute("data-mode", "slides");
    expect(shell).toHaveAttribute("data-report", REPORT_ID);
  });

  it.each(["11111111-1111-4111-8111-111111111121", "11111111-1111-4111-8111-111111111122"])(
    "opens the report named by the period row address: %s",
    async (reportId) => {
      const shell = await renderPage({}, reportId);
      expect(shell).toHaveAttribute("data-report", reportId);
      expect(shell).toHaveAttribute("data-mode", "form");
    },
  );

  it("defaults to form mode when mode is absent", async () => {
    const shell = await renderPage({});
    expect(shell).toHaveAttribute("data-mode", "form");
  });

  it("treats any non-slides mode value as form", async () => {
    const shell = await renderPage({ mode: "bogus" });
    expect(shell).toHaveAttribute("data-mode", "form");
  });

  it("threads the authorId through to the shell", async () => {
    const shell = await renderPage({ authorId: "lead-7" });
    expect(shell).toHaveAttribute("data-author", "lead-7");
  });

  it("ignores repeated mode and author values", async () => {
    const shell = await renderPage({
      mode: ["slides", "form"],
      authorId: ["lead-7", "lead-8"],
    });
    expect(shell).toHaveAttribute("data-mode", "form");
    expect(shell).toHaveAttribute("data-author", "");
  });
});
