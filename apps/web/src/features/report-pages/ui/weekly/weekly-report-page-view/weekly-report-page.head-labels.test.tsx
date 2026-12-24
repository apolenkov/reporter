import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { makeWeeklyReportData } from "../tests/weekly-report-page-harness";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

describe("Head report header status", () => {
  it.each([
    ["open", false, "in progress, data will still change"],
    ["published", false, "Published"],
    ["published", true, "Archived"],
  ] as const)("says where a %s report stands, archived %s", async (status, archived, text) => {
    renderWeeklyReportPage(makeWeeklyReportData(status, { archived }));

    const line = await screen.findByTestId("report-page-status");
    expect(line).toHaveTextContent(`Summary report · ${text}`);
    expect(line).toHaveTextContent(
      status === "open" ? "Submitted 4 of 6 reporters" : "4 of 6 reporters submitted",
    );
  });

  it("keeps the state line when entering Review", async () => {
    const initial = makeWeeklyReportData("open");
    renderWeeklyReportPage({
      ...initial,
      leadSections: initial.leadSections.map((section) => ({ ...section, canReview: true })),
    });
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));

    expect(screen.getByTestId("report-page-status")).toHaveTextContent(
      "in progress, data will still change",
    );
    expect(screen.getAllByRole("button", { name: /^Approve / })).toHaveLength(1);
  });

  it("counts reviewed sections and return requests, and draws no zero requests", async () => {
    renderWeeklyReportPage({
      ...makeWeeklyReportData("open"),
      publicationReadiness: { approved: 3, reopenRequests: 0 },
    });

    const line = await screen.findByTestId("report-page-status");
    expect(line).toHaveTextContent("Reviewed 3 sections");
    expect(line).not.toHaveTextContent("Return requests");
  });

  it("leads from the return requests to the dashboard block that answers them", async () => {
    renderWeeklyReportPage({
      ...makeWeeklyReportData("open"),
      publicationReadiness: { approved: 0, reopenRequests: 1 },
    });

    expect(await screen.findByRole("link", { name: "Return requests: 1" })).toHaveAttribute(
      "href",
      "/head/dashboard#reopen-requests-block",
    );
  });

  it("shows the publication date and the publisher on a published report", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("published"), {
      publication: {
        publishedAt: new Date("2026-04-20T10:00:00.000Z"),
        publishedByName: "Ivanov Ivan",
        timeZone: "UTC",
      },
    });

    expect(await screen.findByTestId("report-page-status")).toHaveTextContent(
      "Published Apr 20, Ivanov I.",
    );
  });
});
