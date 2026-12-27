import "@testing-library/jest-dom/vitest";

import { screen, waitForElementToBeRemoved } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

import {
  renderWeeklyReportPage,
  showAllSections,
} from "../weekly-report-content/weekly-report-page-test-harness";
import { makeWeeklyReportData, PRODUCT_ID_A } from "./weekly-report-page-harness";

interface SectionState {
  readonly status: "draft" | "submitted";
  readonly duty: "red" | "green";
}

function section(id: string, authorName: string, { status, duty }: SectionState) {
  return {
    reportSectionId: `22222222-2222-4222-8222-${id}`,
    reportId: "11111111-1111-4111-8111-111111111111",
    authorId: `33333333-3333-4333-8333-${id}`,
    authorName,
    status,
    submittedAt: status === "submitted" ? new Date("2026-04-14T09:00:00Z") : null,
    projects: [],
    items: [],
    risks: [],
    decisions: [],
    activities: [
      {
        activityId: PRODUCT_ID_A,
        activityName: "Incident duty",
        status: duty,
        derivedStatus: duty,
        note: "Watch",
      },
    ],
  };
}

describe("WeeklyReportPage by lead: the total and the card headings", () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
  });

  it("counts a lead by a blocked direction and follows the filter in both places", async () => {
    renderWeeklyReportPage(
      makeWeeklyReportData("open", {
        portfolioOverview: [],
        leadSections: [
          section("aaaaaaaaaaa1", "Alice", { status: "submitted", duty: "green" }),
          section("aaaaaaaaaaa2", "Boris", { status: "draft", duty: "red" }),
        ],
      }),
      { scope: "lead" },
    );
    await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));

    // The total stands right after the number of leads.
    const total = () => screen.getByText(/^Reporters: /).nextElementSibling;
    expect(screen.getByText("Reporters: 1")).toBeInTheDocument();
    expect(total()).toHaveTextContent(/^1 on track$/);
    expect(screen.getByRole("heading", { level: 2 }).parentElement).toHaveTextContent(/^Alice$/);

    await showAllSections();

    expect(await screen.findByText("Reporters: 2")).toBeInTheDocument();
    expect(total()).toHaveTextContent(/^1 with a blocker, 1 on track$/);
    const [first] = screen.getAllByRole("heading", { level: 2 });
    expect(first).toHaveTextContent("Boris");
    expect(first?.parentElement).toHaveTextContent("1 blocked");
  });
});
