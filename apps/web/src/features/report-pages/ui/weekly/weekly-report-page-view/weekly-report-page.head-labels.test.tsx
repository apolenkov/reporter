import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { HEAD_DEPARTMENT_LABEL } from "../../head/head-report-chrome";
import { makeWeeklyReportData } from "../tests/weekly-report-page-harness";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

describe("Head report lifecycle context parity", () => {
  it.each([
    ["open", false, "Live", "Live · 4 of 6 reporters submitted. Data may still change"],
    ["published", false, "Published", "Published · 4 of 6 reporters submitted"],
    ["published", true, "Archived", "Archived · 4 of 6 reporters submitted"],
  ] as const)("keeps neutral detail for %s, archived %s", async (status, archived, label, text) => {
    renderWeeklyReportPage(makeWeeklyReportData(status, { archived }), {
      headerContextLabel: HEAD_DEPARTMENT_LABEL,
    });
    const badge = (await screen.findByText(label)).parentElement;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected status badge");
    expect(badge).toHaveTextContent(text);
    expect(screen.getByText("Portfolio report")).toBeInTheDocument();
    expect(screen.queryByText("Live portfolio review")).not.toBeInTheDocument();
  });

  it("does not change portfolio context when entering Review", async () => {
    const initial = makeWeeklyReportData("open");
    renderWeeklyReportPage(
      {
        ...initial,
        leadSections: initial.leadSections.map((section) => ({
          ...section,
          canReview: true,
        })),
      },
      { headerContextLabel: HEAD_DEPARTMENT_LABEL },
    );
    await userEvent.click(await screen.findByRole("button", { name: "Review" }));
    expect(screen.getByText("Portfolio report")).toBeInTheDocument();
    const badge = screen.getByText("Live").parentElement;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected status badge");
    expect(badge).toHaveTextContent("Live · 4 of 6 reporters submitted. Data may still change");
    expect(screen.getAllByRole("button", { name: /^Approve / })).toHaveLength(1);
  });

  it("shows approved and reopen-request totals for the head when provided", async () => {
    renderWeeklyReportPage(
      {
        ...makeWeeklyReportData("open"),
        publicationReadiness: { approved: 3, reopenRequests: 1 },
      },
      { headerContextLabel: HEAD_DEPARTMENT_LABEL },
    );
    const badge = (await screen.findByText("Live")).parentElement;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected status badge");
    expect(badge).toHaveTextContent(
      "Live · 4 of 6 reporters submitted · approved 3 sections · reopen requests 1. Data may still change",
    );
  });

  it("shows the publication date and optional publisher on a published report", async () => {
    renderWeeklyReportPage(makeWeeklyReportData("published"), {
      headerContextLabel: HEAD_DEPARTMENT_LABEL,
      publication: {
        publishedAt: new Date("2026-04-20T10:00:00.000Z"),
        publishedByName: "Ivanov Ivan",
        timeZone: "UTC",
      },
    });
    const badge = (await screen.findByText(/^Published Apr 20/u)).parentElement;
    if (!(badge instanceof HTMLElement)) throw new TypeError("expected status badge");
    expect(badge).toHaveTextContent("Published Apr 20, Ivanov I. · 4 of 6 reporters submitted");
  });
});
