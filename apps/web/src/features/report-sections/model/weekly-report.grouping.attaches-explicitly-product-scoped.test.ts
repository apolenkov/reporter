import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  makeWeeklyReportFixture,
  type WeeklyReportFixture,
} from "../../../test-utils/report-section-fixtures";
import { mapWeeklyReport } from "./weekly-report";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const PROJECT_A = "22222222-2222-4222-8222-222222222222";
const PROJECT_B = "33333333-3333-4333-8333-333333333333";
const SECTION_A = "44444444-4444-4444-8444-444444444444";
const AUTHOR_A = "66666666-6666-4666-8666-666666666666";

function baseReport(
  overrides: WeeklyReportFixture = {},
): WeeklyReportReadModel {
  return makeWeeklyReportFixture({
    reportId: REPORT_ID,
    ...overrides,
  });
}

describe("mapWeeklyReport — grouping, severity & escalation", () => {
  it("attaches explicitly product-scoped decisions and priorities", () => {
    const report = baseReport({
      portfolioOverview: [
        {
          productId: PROJECT_A,
          productName: "CRM",
          worstStatus: "green",
          stageCount: 7,
          leadNames: ["Тимлид 1"],
          leadIds: ["695cfa6a-0dd8-50a5-84e5-06c474e139fd"],
        },
      ],
      leadSections: [
        {
          activities: [],
          reportSectionId: SECTION_A,
          reportId: REPORT_ID,
          authorId: AUTHOR_A,
          authorName: "Тимлид 1",
          version: 1,
          status: "submitted",
          submittedAt: new Date("2026-04-19T18:00:00Z"),
          projects: [
            { projectId: PROJECT_A, projectName: "CRM", trafficLight: "green" },
          ],
          items: [
            {
              id: "i1",
              projectId: PROJECT_A,
              type: "current",
              text: "Ship OAuth",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              priorityRank: 1,
            },
          ],
          risks: [],
          decisions: [
            {
              id: "d1",
              productId: PROJECT_A,
              text: "Approve Redis cluster",
              owner: "Head",
              impact: "Caching",
            },
          ],
        },
      ],
    });

    const result = mapWeeklyReport(report);
    const crmReport = result.products.find((p) => p.id === PROJECT_A);
    expect(crmReport?.decisions).toHaveLength(1);
    expect(expectDefined(crmReport?.decisions[0]).text).toBe(
      "Approve Redis cluster",
    );
    expect(crmReport?.priorities).toHaveLength(1);
    expect(expectDefined(crmReport?.priorities[0]).text).toBe("Ship OAuth");
  });

  it("groups decisions and priorities by explicit productId when present", () => {
    const report = baseReport({
      portfolioOverview: [
        {
          productId: PROJECT_A,
          productName: "CRM",
          worstStatus: "green",
          stageCount: 7,
          leadNames: ["Тимлид 1"],
          leadIds: ["695cfa6a-0dd8-50a5-84e5-06c474e139fd"],
        },
        {
          productId: PROJECT_B,
          productName: "Billing",
          worstStatus: "yellow",
          stageCount: 7,
          leadNames: ["Тимлид 1"],
          leadIds: ["695cfa6a-0dd8-50a5-84e5-06c474e139fd"],
        },
      ],
      leadSections: [
        {
          activities: [],
          reportSectionId: SECTION_A,
          reportId: REPORT_ID,
          authorId: AUTHOR_A,
          authorName: "Тимлид 1",
          version: 1,
          status: "submitted",
          submittedAt: new Date("2026-04-19T18:00:00Z"),
          projects: [
            { projectId: PROJECT_A, projectName: "CRM", trafficLight: "green" },
            {
              projectId: PROJECT_B,
              projectName: "Billing",
              trafficLight: "yellow",
            },
          ],
          items: [
            {
              id: "i1",
              projectId: PROJECT_B,
              type: "current",
              text: "Stabilize Billing jobs",
              tag: "feature",
              workflowStatus: "in_progress",
              carriedOver: false,
              priorityRank: 1,
            },
          ],
          risks: [],
          decisions: [
            {
              id: "d1",
              text: "Approve Billing migration",
              owner: "Head",
              impact: "Payment rollout",
              productId: PROJECT_B,
            },
          ],
        },
      ],
    });

    const result = mapWeeklyReport(report);
    const crmReport = result.products.find((p) => p.id === PROJECT_A);
    const billingReport = result.products.find((p) => p.id === PROJECT_B);

    expect(crmReport?.decisions).toHaveLength(0);
    expect(crmReport?.priorities).toHaveLength(0);
    expect(billingReport?.decisions).toHaveLength(1);
    expect(expectDefined(billingReport?.decisions[0]).text).toBe(
      "Approve Billing migration",
    );
    expect(expectDefined(billingReport?.decisions[0]).badge).toBe("Billing");
    expect(billingReport?.priorities).toHaveLength(1);
    expect(expectDefined(billingReport?.priorities[0]).text).toBe(
      "Stabilize Billing jobs",
    );
  });

  it("preserves period info from the API", () => {
    const result = mapWeeklyReport(
      baseReport({ periodState: "published", periodStatus: "published" }),
    );
    expect(result.period.id).toBe(REPORT_ID);
    expect(result.period.dateRange).toBe("Apr 14–20, 2026");
    expect(result.period.isCurrent).toBe(false); // published periods aren't "current"
  });
});
