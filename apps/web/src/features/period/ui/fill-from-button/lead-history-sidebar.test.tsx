// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { LeadHistoryList } from "./lead-history-list";
import { LeadHistoryRegularity } from "./lead-history-sidebar";

function makeEntry(status: HistoryEntry["status"], index: number): HistoryEntry {
  return {
    id: `id-${index}`,
    periodId: `period-${index}`,
    weekLabel: `Week ${20 + index}`,
    dateRange: "May 11-17, 2026",
    status,
    archived: status === "archived",
    submissionState: status === "draft" ? "not-submitted" : "unavailable",
    submittedAt: null,
    createdAt: null,
    lastEditAt: null,
    trafficLights: { green: 1, yellow: 0, red: 0, empty: 0 },
    itemCount: 3,
    riskCount: 0,
    decisionCount: 0,
    priorityCount: 0,
    productCount: 1,
  };
}

const latest: HistoryEntry = {
  ...makeEntry("submitted", 2),
  trafficLights: { green: 6, yellow: 1, red: 3, empty: 0 },
  riskCount: 4,
  itemCount: 13,
};
const previous: HistoryEntry = {
  ...makeEntry("submitted", 1),
  trafficLights: { green: 8, yellow: 0, red: 1, empty: 0 },
  riskCount: 2,
  itemCount: 11,
};

describe("History week comparison", () => {
  it("puts the actual changes on the row and discloses the remaining changes without a sidebar", () => {
    render(<LeadHistoryList entries={[latest, previous]} />);
    const week = screen.getByRole("article", { name: "Week 22" });
    expect(within(week).getByText("More blocked products")).toBeVisible();
    expect(within(week).getByText("3 blocked, 1 at risk")).toBeVisible();
    expect(within(week).getByText(/More products at risk/)).not.toBeVisible();
    fireEvent.click(within(week).getByRole("button", { name: /Details/ }));
    expect(
      within(week).getByText(
        /More products at risk.*Fewer products on track.*More risks.*More items/,
      ),
    ).toBeVisible();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
  it("keeps drafts and reopened weeks out of the comparison", () => {
    render(
      <LeadHistoryList
        entries={[makeEntry("draft", 4), makeEntry("reopened", 3), latest, previous]}
      />,
    );
    expect(
      within(screen.getByRole("article", { name: "Week 22" })).getByText("More blocked products"),
    ).toBeVisible();
    expect(
      within(screen.getByRole("article", { name: "Week 24" })).queryByText(
        /previous report|completed week/,
      ),
    ).not.toBeInTheDocument();
  });
  it("says when one completed week has no predecessor", () => {
    render(<LeadHistoryList entries={[latest]} />);
    expect(screen.getByText("No earlier completed week in the list")).toBeVisible();
    expect(screen.getByText("3 blocked, 1 at risk")).toBeVisible();
  });
  it("names the change when products gain a status", () => {
    const unmarked = { ...previous, trafficLights: { ...latest.trafficLights, empty: 2 } };
    render(<LeadHistoryList entries={[latest, unmarked]} />);
    expect(screen.getByText("Fewer products without a status")).toBeVisible();
  });
  it("can compare compiled published and archived weeks without inventing a personal submission", () => {
    render(<LeadHistoryList entries={[makeEntry("published", 1), makeEntry("archived", 0)]} />);
    expect(screen.getByText("Unchanged from previous report")).toBeVisible();
    expect(screen.queryByText("Not submitted")).not.toBeInTheDocument();
  });
  it("leaves an empty list empty", () => {
    render(<LeadHistoryList entries={[]} />);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });
});

describe("Lead reporting regularity", () => {
  it("shows the supplied calendar streak and the submitted ratio in one line", () => {
    const { rerender } = render(<LeadHistoryRegularity entries={[latest, previous]} streak={5} />);
    expect(
      screen.getByText(
        /Weeks submitted: 2 of 2.*Submitted 5 weeks in a row. Archived weeks count too./,
      ),
    ).toBeVisible();
    rerender(<LeadHistoryRegularity entries={[latest, previous]} streak={2} />);
    expect(screen.getByText(/Submitted 2 weeks in a row./)).toBeVisible();
    expect(screen.queryByText(/Archived weeks count too/)).not.toBeInTheDocument();
  });
  it.each([
    [2, "Отправлено подряд: 2 недели."],
    [5, "Отправлено подряд: 5 недель."],
    [21, "Отправлено подряд: 21 неделя."],
  ])("declines the Russian week for %i", (streak, copy) => {
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistoryRegularity entries={[latest]} streak={streak} />
      </I18nProvider>,
    );
    expect(screen.getByText(copy, { exact: false })).toBeVisible();
  });
  it("does not call a reopened latest period a draft", () => {
    render(
      <LeadHistoryRegularity
        entries={[makeEntry("reopened", 0), makeEntry("published", 1)]}
        streak={0}
      />,
    );
    expect(screen.getByText(/Most recent period is not completed/)).toBeVisible();
    expect(screen.queryByText(/still a draft/)).toBeNull();
  });
  it("does not invent last-week recency for one old completed entry", () => {
    render(<LeadHistoryRegularity entries={[makeEntry("submitted", 0)]} streak={1} />);
    expect(screen.getByText(/Most recent period submitted/)).toBeVisible();
    expect(screen.queryByText(/Last week/)).toBeNull();
  });
  it("keeps the archived streak even when no weeks are listed", () => {
    render(<LeadHistoryRegularity entries={[]} streak={3} />);
    expect(screen.getByText(/Submitted 3 weeks in a row. Archived weeks count too/)).toBeVisible();
    expect(screen.queryByText(/Weeks submitted/)).not.toBeInTheDocument();
  });
  it("does not render a misleading regularity line without data", () => {
    render(<LeadHistoryRegularity entries={[]} streak={0} />);
    expect(screen.queryByText(/Reporting Streak/)).not.toBeInTheDocument();
  });
});
