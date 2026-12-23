import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import { mapReviewDashboardData } from "../../model/dashboard";
import {
  queueLeadId,
  queueReport,
  queueReviewRow,
  queueSection,
} from "../../model/dashboard-queue.fixtures";
import { LeadQueueDetail } from "../dashboard-source-slot/lead-queue-detail";
import { freshnessLabel } from "../dashboard-source-slot/lead-row-format";
import { LeadSummaryTable } from "../dashboard-source-slot/lead-summary-table";

vi.mock("../../../../shared/lib/auth/session-provider", () => ({
  useOrganizationTimeZone: () => "Europe/Moscow",
}));
vi.mock("../dashboard-source-slot/lead-queue-actions", () => ({
  LeadPrimaryAction: () => null,
  LeadSecondaryActions: () => null,
}));

// Moscow: 18 April 23:00 to 20 April 00:30. UTC and New York see one day between.
const LAST_EDIT = new Date("2026-04-18T20:00:00.000Z");
const NOW = new Date("2026-04-19T21:30:00.000Z");

function editedLead() {
  const row = queueReviewRow(queueLeadId(1), "Alex Lead");
  const report = queueReport([queueSection(row.leadId, row.leadName, "draft")]);
  const mapped = mapReviewDashboardData({ review: [row], weeklyReport: report, now: NOW });
  const lead = expectDefined(mapped.leads[0]);
  return { ...lead, lastEditAt: LAST_EDIT };
}

describe("lead queue days on the organization clock", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("counts the row freshness in the organization's days", () => {
    vi.stubEnv("TZ", "America/New_York");

    expect(freshnessLabel(editedLead(), { timeZone: "Europe/Moscow", now: NOW })).toBe(
      "Edited 2d ago",
    );
  });

  it("passes the organization clock to the table row", () => {
    vi.stubEnv("TZ", "America/New_York");

    render(
      <LeadSummaryTable
        leads={[editedLead()]}
        reportId="10000000-0000-4000-8000-000000000001"
        onMutated={vi.fn()}
        now={NOW}
      />,
    );

    expect(screen.getByText("Edited 2d ago")).toBeVisible();
  });

  it("counts the detail facts in the organization's days", () => {
    vi.stubEnv("TZ", "America/New_York");

    render(
      <LeadQueueDetail
        lead={editedLead()}
        reportId="10000000-0000-4000-8000-000000000001"
        detailId="detail"
        onMutated={vi.fn()}
        now={NOW}
      />,
    );

    expect(screen.getByText("2d ago")).toBeVisible();
  });
});
