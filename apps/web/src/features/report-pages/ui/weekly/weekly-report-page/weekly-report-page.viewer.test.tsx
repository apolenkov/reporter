import "@testing-library/jest-dom/vitest";

import { fireEvent, screen, waitForElementToBeRemoved, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/viewer/report",
}));

import { expectDefined } from "../../../../../test-utils/expect-defined";
import {
  AUTHOR_ID_A,
  makeWeeklyReportData,
  PRODUCT_ID_A,
  PRODUCT_ID_B,
} from "../tests/weekly-report-page-harness";
import {
  renderWeeklyReportPage,
  showAllSections,
} from "../weekly-report-content/weekly-report-page-test-harness";
import {
  draftSection,
  submittedSection,
  TWO_PRODUCT_OVERVIEW,
} from "./weekly-report-page.section-filter.fixtures";

describe("WeeklyReportPage for an observer on a live week", () => {
  afterEach(() => {
    window.sessionStorage.clear();
    vi.unstubAllGlobals();
  });
  it("leaves scrolling to navigation and remembers drafts for the same user and week across reloads", async () => {
    const data = makeWeeklyReportData("open", {
      portfolioOverview: TWO_PRODUCT_OVERVIEW,
      leadSections: [submittedSection(), draftSection()],
    });
    const visit = async (reportId = data.reportId, userId = "reader") => {
      const page = renderWeeklyReportPage({ ...data, reportId }, { role: "viewer", userId });
      await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
      return page;
    };
    const toggle = () =>
      within(expectDefined(document.getElementById(`report-product-${PRODUCT_ID_B}`))).getByRole(
        "button",
        { name: /Product Beta/u },
      );
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    const first = await visit();
    await showAllSections();
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    vi.stubGlobal("scrollY", 500);
    fireEvent.scroll(window);
    // Bringing the History link into view scrolls the header to the top before unmount.
    vi.stubGlobal("scrollY", 0);
    fireEvent.scroll(window);
    first.unmount();
    expect(JSON.stringify(window.sessionStorage)).not.toContain(":scroll");
    const other = await visit("22222222-2222-4222-8222-aaaaaaaaaaaa");
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(scroll).not.toHaveBeenCalledWith(0, 500);
    other.unmount();
    const anotherReader = await visit(data.reportId, "another-reader");
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Only submitted sections" })).toBeVisible();
    anotherReader.unmount();
    vi.spyOn(performance, "timeOrigin", "get").mockReturnValue(performance.timeOrigin + 1000);
    await visit();
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "All sections" })).toBeVisible();
    await new Promise(requestAnimationFrame);
    expect(scroll).not.toHaveBeenCalled();
  });
  it("remembers a product across visits without persisting its title", async () => {
    const data = makeWeeklyReportData("open", {
      portfolioOverview: TWO_PRODUCT_OVERVIEW,
      leadSections: [submittedSection()],
    });
    const visit = () => renderWeeklyReportPage(data, { role: "viewer" });
    const toggle = () =>
      within(expectDefined(document.getElementById(`report-product-${PRODUCT_ID_A}`))).getByRole(
        "button",
        { name: /Product Alpha/u },
      );
    const first = visit();
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    first.unmount();
    const second = visit();
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(JSON.stringify(window.sessionStorage)).not.toContain("Product Alpha");
    fireEvent.click(toggle());
    second.unmount();
    visit();
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });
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
