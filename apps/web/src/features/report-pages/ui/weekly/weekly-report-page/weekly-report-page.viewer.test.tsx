import "@testing-library/jest-dom/vitest";

import { screen, waitForElementToBeRemoved } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/viewer/report",
}));

import {
  AUTHOR_ID_A,
  makeWeeklyReportData,
  PRODUCT_ID_A,
} from "../tests/weekly-report-page-harness";
import {
  renderWeeklyReportPage,
  showAllSections,
} from "../weekly-report-content/weekly-report-page-test-harness";

describe("WeeklyReportPage for an observer on a live week", () => {
  it("offers no publish or review control and keeps drafts back until all sections", async () => {
    renderWeeklyReportPage(
      {
        ...makeWeeklyReportData("open", {
          portfolioOverview: [
            {
              productId: PRODUCT_ID_A,
              productName: "Product Alpha",
              worstStatus: "green",
              stageCount: 1,
              leadNames: ["Alice"],
              leadIds: ["5ccd4f78-2a3d-58e4-889a-e9ad6be0b941"],
            },
          ],
          leadSections: [
            {
              reportSectionId: "22222222-2222-4222-8222-aaaaaaaaaaa1",
              reportId: "11111111-1111-4111-8111-111111111111",
              authorId: AUTHOR_ID_A,
              authorName: "Alice",
              status: "draft",
              submittedAt: null,
              projects: [
                {
                  projectId: PRODUCT_ID_A,
                  projectName: "Product Alpha",
                  trafficLight: "green",
                },
              ],
              items: [
                {
                  id: "33333333-3333-4333-8333-aaaaaaaaaa01",
                  projectId: PRODUCT_ID_A,
                  type: "current",
                  text: "Draft task in progress",
                  tag: "Dev",
                  workflowStatus: "in_progress",
                  stageNames: ["Development"],
                  carriedOver: false,
                },
              ],
              risks: [],
              decisions: [],
            },
          ],
        }),
        submissionCount: 0,
      },
      { role: "viewer" },
    );
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    expect(screen.queryByRole("button", { name: /publish/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Report mode" })).not.toBeInTheDocument();
    expect(screen.queryByTestId("acknowledge-body")).not.toBeInTheDocument();
    expect(screen.queryByText("Draft task in progress")).not.toBeInTheDocument();
    await showAllSections();
    expect((await screen.findAllByText("Draft task in progress")).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /publish/i })).not.toBeInTheDocument();
  });
});
