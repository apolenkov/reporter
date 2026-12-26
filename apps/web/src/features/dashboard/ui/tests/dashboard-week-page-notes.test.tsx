// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { mapReviewDashboardData, mapWeeklyDashboardData } from "../../model/dashboard";
import {
  QUEUE_NOW,
  queueLeadId,
  queueReport,
  queueSection,
  queueVerdict,
} from "../../model/dashboard-queue.fixtures";
import { LeadAttentionNotes } from "../dashboard-parts/lead-attention-badges";
import { DashboardPageHeader } from "../week-page/dashboard-page-header";
import { DashboardFootnote } from "../week-page/dashboard-panels";
import { queueGroups } from "../week-page/queue-groups";

function footnote(decisionCount: number, markedProductCount: number, includesDrafts = false) {
  const weekly = mapWeeklyDashboardData({ weeklyReport: queueReport([]), now: QUEUE_NOW });
  return (
    <DashboardFootnote
      weekly={{
        ...weekly,
        kpi: { ...weekly.kpi, decisionCount, markedProductCount, includesDrafts },
      }}
    />
  );
}

describe("the line under the queue", () => {
  it("states the decisions and the statuses without a risk", () => {
    render(footnote(3, 2));

    expect(screen.getByText("Decisions this week: 3.")).toBeVisible();
    expect(screen.getByText("Product statuses without a risk or blocker: 2.")).toBeVisible();
    expect(screen.getByText("Submitted only")).toBeVisible();
  });

  it("says when the figures count drafts too", () => {
    render(footnote(3, 2, true));

    expect(screen.getByText("Drafts included")).toBeVisible();
  });

  it("leaves the statuses out when there are none", () => {
    render(footnote(0, 0));

    expect(screen.getByText("Decisions this week: 0.")).toBeVisible();
    expect(screen.queryByText(/without a risk or blocker/)).toBeNull();
  });
});

describe("the reviewed group", () => {
  it("holds approved reports between the unchecked and the unfinished ones", () => {
    const approved = { canReview: true, reviews: [queueVerdict("approved")] };
    const weeklyReport = queueReport([
      queueSection(queueLeadId(1), "Anna", "draft"),
      queueSection(queueLeadId(2), "Boris", { status: "submitted", ...approved }),
      queueSection(queueLeadId(3), "Clara", { status: "submitted", canReview: true }),
    ]);
    const { leads } = mapReviewDashboardData({ weeklyReport, now: QUEUE_NOW });

    expect(
      queueGroups(leads).map((group) => [group.key, group.leads.map(({ name }) => name)]),
    ).toEqual([
      ["unchecked", ["Clara"]],
      ["checked", ["Boris"]],
      ["working", ["Anna"]],
    ]);
  });
});

describe("the deadline line without a running deadline", () => {
  it.each([
    ["published", new Date("2026-07-17T15:00:00.000Z"), "Submissions are closed"],
    ["open", null, "No deadline"],
  ] as const)("says it for a %s week", (periodStatus, deadline, text) => {
    render(
      <DashboardPageHeader
        organizationName="Organization"
        weeklyReport={{ ...queueReport([], periodStatus), deadline }}
        deadline={{ left: "", moment: "" }}
        leads={[]}
        now={QUEUE_NOW}
      />,
    );

    expect(screen.getByText(text)).toBeVisible();
    expect(screen.queryByTestId("dashboard-deadline")).toBeNull();
  });
});

describe("the deadline line while the week loads", () => {
  it("keeps the organisation and a same-line period placeholder", () => {
    const { container } = render(
      <DashboardPageHeader
        organizationName="Organization"
        weeklyReport={undefined}
        deadline={undefined}
        leads={undefined}
        now={QUEUE_NOW}
      />,
    );

    expect(screen.getByText("Organization")).toBeVisible();
    expect(screen.getByText("Loading current period…")).toHaveClass("sr-only");
    expect(container.querySelector('[data-slot="skeleton"]')).toHaveClass("h-5", "w-40");
  });
});

it("distinguishes a resubmitted correction without overriding a current verdict", () => {
  const returned = queueVerdict("changes_requested", false);
  const weeklyReport = queueReport([
    queueSection(queueLeadId(1), "Ann", { status: "submitted", reviews: [returned] }),
    queueSection(queueLeadId(2), "Bea", {
      status: "submitted",
      reviews: [queueVerdict("approved", false)],
    }),
    queueSection(queueLeadId(3), "Cam", {
      status: "submitted",
      reviews: [returned, queueVerdict("approved")],
    }),
    queueSection(queueLeadId(4), "Dan", { status: "draft", reviews: [returned] }),
    queueSection(queueLeadId(5), "Eva", {
      status: "submitted",
      reviews: [queueVerdict("changes_requested")],
    }),
  ]);
  const { leads } = mapReviewDashboardData({ weeklyReport, now: QUEUE_NOW, locale: "ru" });
  render(
    <>
      {leads.map((lead) => (
        <LeadAttentionNotes key={lead.id} lead={lead} />
      ))}
    </>,
  );
  expect(screen.getByText("Исправлено, требует проверки")).toBeVisible();
  expect(screen.getByText("Ожидает проверки")).toBeVisible();
  expect(leads.find((lead) => lead.id === queueLeadId(3))?.reviewState).toBe("approved");
  expect(leads.find((lead) => lead.id === queueLeadId(5))?.reviewState).toBe("changes-requested");
});
