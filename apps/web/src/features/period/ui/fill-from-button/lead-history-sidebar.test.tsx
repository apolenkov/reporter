// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { LeadHistorySidebar } from "./lead-history-sidebar";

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

const valueOf = (label: string) => screen.getByText(label).nextElementSibling;

describe("LeadHistorySidebar week comparison", () => {
  it("sets the latest completed week against the one before it", () => {
    const older = { ...makeEntry("submitted", 0), riskCount: 90 };
    render(<LeadHistorySidebar entries={[latest, previous, older]} streak={3} />);

    expect(screen.getByText("Week 22 compared with Week 21")).toBeVisible();
    expect(valueOf("Products blocked")).toHaveTextContent("3was 1");
    expect(valueOf("Products at risk")).toHaveTextContent("1was 0");
    expect(valueOf("Products on track")).toHaveTextContent("6was 8");
    expect(valueOf("Risks")).toHaveTextContent("4was 2");
    expect(valueOf("Items")).toHaveTextContent("13was 11");
    expect(screen.getByText("Weeks submitted: 3 of 3")).toBeVisible();
  });

  it("leaves a draft and a reopened week out of the comparison", () => {
    const entries = [makeEntry("draft", 4), makeEntry("reopened", 3), latest, previous];
    render(<LeadHistorySidebar entries={entries} streak={0} />);

    expect(screen.getByText("Week 22 compared with Week 21")).toBeVisible();
    expect(screen.getByText("Weeks submitted: 2 of 4")).toBeVisible();
  });

  it("shows one completed week without a comparison", () => {
    render(<LeadHistorySidebar entries={[latest]} streak={1} />);

    expect(screen.getByText("Week 22: no earlier completed week in the list")).toBeVisible();
    expect(valueOf("Products blocked")).toHaveTextContent(/^3$/);
  });

  it("names products without a status when either week has any", () => {
    const { rerender } = render(<LeadHistorySidebar entries={[latest, previous]} streak={2} />);
    expect(screen.queryByText("Products without a status")).not.toBeInTheDocument();

    const unmarked = { ...previous, trafficLights: { ...previous.trafficLights, empty: 2 } };
    rerender(<LeadHistorySidebar entries={[latest, unmarked]} streak={2} />);
    expect(valueOf("Products without a status")).toHaveTextContent("0was 2");
  });

  it("gives a reader of published weeks no submission ratio", () => {
    const entries = [makeEntry("published", 1), makeEntry("archived", 0)];
    render(<LeadHistorySidebar entries={entries} streak={2} viewerMode />);

    expect(screen.getByText("Week 21 compared with Week 20")).toBeVisible();
    expect(screen.queryByText(/submitted/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/%|\d\/\d/)).not.toBeInTheDocument();
  });

  it("shows the empty state when there is no history", () => {
    render(<LeadHistorySidebar entries={[]} streak={0} viewerMode />);

    expect(screen.getByText("No completed weeks yet.")).toBeVisible();
    expect(screen.getByText("No history yet.")).toBeVisible();
  });
});

describe("LeadHistorySidebar streak", () => {
  it("shows the calendar streak it is given, not the number of listed weeks", () => {
    const { rerender } = render(<LeadHistorySidebar entries={[latest, previous]} streak={5} />);
    expect(screen.getByText("Submitted 5 weeks in a row. Archived weeks count too.")).toBeVisible();

    rerender(<LeadHistorySidebar entries={[latest, previous]} streak={5} viewerMode />);
    expect(screen.getByText("Completed 5 weeks in a row. Archived weeks count too.")).toBeVisible();

    rerender(<LeadHistorySidebar entries={[latest, previous]} streak={2} />);
    expect(screen.getByText("Submitted 2 weeks in a row.")).toBeVisible();
  });

  it.each([
    [2, "Отправлено подряд: 2 недели."],
    [5, "Отправлено подряд: 5 недель."],
    [21, "Отправлено подряд: 21 неделя."],
  ])("declines the Russian week for %i", (streak, copy) => {
    render(
      <I18nProvider initialLocale="ru">
        <LeadHistorySidebar entries={[latest]} streak={streak} />
      </I18nProvider>,
    );
    expect(screen.getByText(copy, { exact: false })).toBeVisible();
  });
});

describe.each([false, true])("History neutral streak copy viewerMode=%s", (viewerMode) => {
  it("does not call a reopened latest period a draft", () => {
    render(
      <LeadHistorySidebar
        entries={[makeEntry("reopened", 0), makeEntry("published", 1)]}
        streak={0}
        viewerMode={viewerMode}
      />,
    );
    expect(screen.getByText(/Most recent period is not completed/)).toBeVisible();
    expect(screen.queryByText(/still a draft/)).toBeNull();
  });
  it("does not invent last-week recency for one old completed entry", () => {
    render(
      <LeadHistorySidebar
        entries={[makeEntry(viewerMode ? "published" : "submitted", 0)]}
        streak={1}
        viewerMode={viewerMode}
      />,
    );
    expect(
      screen.getByText(new RegExp(`Most recent period ${viewerMode ? "completed" : "submitted"}`)),
    ).toBeVisible();
    expect(screen.queryByText(/Last week/)).toBeNull();
  });
});
