// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { ViewerContextControls } from "../viewer-context-controls";

type HistoryState = "error" | "loading";

function controls(state: HistoryState) {
  return (
    <I18nProvider initialLocale="en">
      <ViewerContextControls
        periods={[]}
        reportId="r1"
        urlBuilder={(id) => `/reports/${id}`}
        includeArchive={false}
        setIncludeArchive={vi.fn()}
        scope="product"
        setScope={vi.fn()}
        editHref="/reports/r1"
        slidesHref="/reports/r1?mode=slides"
        mode="form"
        historyError={state === "error"}
        historyLoading={state === "loading"}
        historyTruncated={false}
      />
    </I18nProvider>
  );
}

describe("Viewer archive toggle focus", () => {
  it.each([
    ["error", "loading"],
    ["loading", "error"],
  ] as const)("keeps the focused switch when history goes from %s to %s", (from, to) => {
    const { rerender } = render(controls(from));
    const archive = screen.getByRole("switch");
    archive.focus();

    rerender(controls(to));

    expect(screen.getByRole("switch")).toBe(archive);
    expect(archive).toHaveFocus();
  });
});
