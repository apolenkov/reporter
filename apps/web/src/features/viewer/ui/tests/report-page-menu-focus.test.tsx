// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { ReportPageMenu } from "../../../report-pages/ui/report-page/report-page-menu";

type HistoryState = "error" | "loading";

function menu(state: HistoryState, audience: "head" | "viewer" = "viewer") {
  return (
    <I18nProvider initialLocale="en">
      <ReportPageMenu
        controls={{
          audience,
          periods: [],
          urlBuilder: (id) => `/reports/${id}`,
          includeArchive: false,
          setIncludeArchive: vi.fn(),
          historyError: state === "error",
          historyLoading: state === "loading",
          historyTruncated: false,
          scope: "product",
          setScope: vi.fn(),
          slidesHref: "/reports/r1?mode=slides",
          reportHref: "/reports/r1",
        }}
      />
    </I18nProvider>
  );
}

describe("Report page menu", () => {
  it("offers PDF recovery only to the head without requiring a failed export", async () => {
    const { rerender } = render(menu("error", "head"));
    await userEvent.click(screen.getByRole("button"));
    const pdf = { name: "Open PDF exports" };
    expect(screen.getByRole("link", pdf)).toHaveAttribute("href", "/pdf-exports");

    rerender(menu("error"));
    expect(screen.getByRole("switch")).toBeVisible();
    expect(screen.queryByRole("link", pdf)).toBeNull();
  });

  it.each([
    ["error", "loading"],
    ["loading", "error"],
  ] as const)("keeps the focused switch when history goes from %s to %s", async (from, to) => {
    const { rerender } = render(menu(from));
    await userEvent.click(screen.getByRole("button"));
    const archive = screen.getByRole("switch");
    archive.focus();

    rerender(menu(to));

    expect(screen.getByRole("switch")).toBe(archive);
    expect(archive).toHaveFocus();
  });
});
