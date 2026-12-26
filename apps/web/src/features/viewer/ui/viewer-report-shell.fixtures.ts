import "@testing-library/jest-dom/vitest";

import { useQuery } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import { expect, vi } from "vitest";

import { makeQueryState } from "../../../test-utils/query-state";

export const REPORT_ID = "test-report-001";

export function mockReopenedWeek(): void {
  vi.mocked(useQuery).mockImplementation((options) => {
    if (options.queryKey[0] === "weeklyReport.get") {
      return makeQueryState({
        data: {
          status: "active",
          reportId: REPORT_ID,
          periodStart: "2026-06-08T00:00:00.000Z",
          periodEnd: "2026-06-14T00:00:00.000Z",
          periodStatus: "reopened",
        },
      });
    }
    return makeQueryState({ data: { entries: [] } });
  });
}

export function expectDisabledPdf(): void {
  const button = screen.getByRole("button", { name: /export pdf/i });
  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleDescription("Publish or re-publish the report to export PDF.");
  expect(screen.getByTestId("export-pdf-disabled-trigger")).toHaveAttribute("tabindex", "0");
  expect(screen.getByTestId("export-pdf-disabled-caption")).toHaveTextContent(
    "Available after publish",
  );
}

export function expectPublishedPdf(): void {
  const exportButtons = screen.getAllByRole("button", {
    name: /export pdf/i,
  });
  expect(exportButtons).toHaveLength(1);
  const documentActions = screen.getByRole("group", {
    name: "Document actions",
  });
  expect(within(documentActions).getByRole("button", { name: /export pdf/i })).toBeEnabled();
}
