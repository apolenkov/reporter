import type { CompiledHistoryEntry, UserSession } from "@weeklyreport/shared";

import {
  makeReportSectionFixture,
  makeWeeklyReportFixture,
} from "../../../test-utils/report-section-fixtures";

export const REPORT_ID = "10000000-0000-4000-8000-000000000001";
const PRODUCT_ID = "10000000-0000-4000-8000-000000000004";
const PERIOD_START = new Date("2026-05-04T00:00:00.000Z");
const PERIOD_END = new Date("2026-05-10T23:59:59.999Z");

export const SESSION: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: REPORT_ID,
  activeReportSectionId: "a0000000-0000-4000-8000-000000000011",
};

export const SECTION = makeReportSectionFixture({
  reportId: REPORT_ID,
  projects: [
    {
      projectId: PRODUCT_ID,
      projectName: "Payments",
      trafficLight: "green",
      ownedStages: [
        {
          stageId: "10000000-0000-4000-8000-000000000006",
          stageName: "Development",
          sortOrder: 0,
          status: "green",
        },
      ],
      stageSet: [
        {
          stageId: "10000000-0000-4000-8000-000000000006",
          stageName: "Development",
          sortOrder: 0,
        },
      ],
    },
  ],
  items: [
    {
      id: "10000000-0000-4000-8000-000000000007",
      stableId: "10000000-0000-4000-8000-000000000008",
      projectId: PRODUCT_ID,
      activityId: null,
      type: "current",
      text: "Current work for Payments",
      tag: "delivery",
      workflowStatus: "in_progress",
      pausedReason: null,
      carriedOver: false,
      nextStepText: null,
      stageNames: ["Development"],
    },
  ],
});

export const WEEKLY = {
  status: "active",
  ...makeWeeklyReportFixture({
    reportId: REPORT_ID,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    periodState: "open",
    periodStatus: "open",
    weekLabel: "Week 19",
    submissionCount: 1,
    totalLeads: 1,
    portfolioOverview: [
      {
        productId: PRODUCT_ID,
        productName: "Payments",
        worstStatus: "green",
        stageCount: 1,
        leadNames: ["Test Lead"],
        leadIds: ["10000000-0000-4000-8000-000000000003"],
      },
    ],
    leadSections: [
      {
        reportId: REPORT_ID,
        status: "submitted",
        submittedAt: new Date("2026-05-08T10:00:00.000Z"),
        projects: [
          {
            projectId: PRODUCT_ID,
            projectName: "Payments",
            trafficLight: "green",
          },
        ],
        items: SECTION.items,
      },
    ],
  }),
};

export const COMPILED_ENTRY: CompiledHistoryEntry = {
  reportId: REPORT_ID,
  periodStart: PERIOD_START,
  periodEnd: PERIOD_END,
  publishedAt: new Date("2026-05-11T09:00:00.000Z"),
  archived: false,
  reopened: false,
  publishedByName: "Head User",
  trafficLights: { green: 2, yellow: 0, red: 0, empty: 0 },
  markedWithoutRiskCount: 0,
  itemCount: 2,
  riskCount: 0,
  decisionCount: 1,
  priorityCount: 1,
  sectionCount: 2,
  productCount: 2,
};

export const STATUS_OVERVIEW = {
  current: {
    reportId: REPORT_ID,
    periodStart: PERIOD_START,
    periodEnd: PERIOD_END,
    section: SECTION,
  },
  predecessor: { availability: "unavailable", reason: "no_predecessor" },
};
