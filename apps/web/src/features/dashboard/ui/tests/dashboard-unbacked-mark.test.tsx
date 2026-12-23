// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildEscalationsFromReadSections } from "@weeklyreport/shared";
import {
  STATUS_RULE_CASES,
  statusRuleProductId,
  statusRuleSection,
} from "@weeklyreport/shared/test-utils";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { mapReviewDashboardData, mapWeeklyDashboardData } from "../../model/dashboard";
import { QUEUE_NOW, queueReport } from "../../model/dashboard-queue.fixtures";
import { BlockedAtRiskTable } from "../blocked-at-risk-table";
import { KpiCards } from "../dashboard-source-slot/kpi-cards";
import { LeadSummaryTable } from "../dashboard-source-slot/lead-summary-table";

vi.mock("../dashboard-source-slot/lead-queue-actions", () => ({
  LeadPrimaryAction: () => null,
  LeadSecondaryActions: () => null,
}));

const NOTES = {
  red: "Blocked status without a blocker",
  yellow: "At-risk status without a risk",
} as const;

// openspec: head-dashboard-clarity. A mark is no issue, so it needs its own place.
describe("a mark without a risk on the dashboard", () => {
  it("is counted at once and named with its note in the lead's details, not among the issues", () => {
    const own = statusRuleSection();
    const report = {
      ...queueReport([own]),
      escalations: buildEscalationsFromReadSections([own]),
    };
    const weekly = mapWeeklyDashboardData({ weeklyReport: report, now: QUEUE_NOW });
    const { leads } = mapReviewDashboardData({ weeklyReport: report, now: QUEUE_NOW });
    const marked = STATUS_RULE_CASES.flatMap(({ unbackedMark }, index) =>
      unbackedMark === null
        ? []
        : [{ name: own.projects[index]?.projectName, note: NOTES[unbackedMark], index }],
    );

    render(
      <>
        <KpiCards data={weekly.kpi} />
        <section aria-label="Issues">
          <BlockedAtRiskTable items={weekly.blockedAtRisk} />
        </section>
        <LeadSummaryTable leads={leads} reportId={report.reportId} onMutated={vi.fn()} />
      </>,
    );
    const kpi = screen.getByRole("region", {
      name: /Products with a status without a risk: 2$/,
    });
    expect(
      within(kpi).getByText(`Products with a status without a risk: ${marked.length}`),
    ).toBeVisible();
    expect(document.querySelector('[data-attention="marked-products"]')).toHaveTextContent(
      `Products with a status without a risk: ${marked.length}`,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Details for/ }));
    const list = screen.getByRole("list", {
      name: `Products with a status without a risk: ${marked.length}`,
    });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map(({ textContent }) => textContent),
    ).toEqual(marked.map(({ name, note }) => `${expectDefined(name)}${note}`));
    const listed = new Set(weekly.blockedAtRisk.map(({ productId }) => productId));
    expect(marked.filter(({ index }) => listed.has(statusRuleProductId(index)))).toEqual([]);
  });
});
