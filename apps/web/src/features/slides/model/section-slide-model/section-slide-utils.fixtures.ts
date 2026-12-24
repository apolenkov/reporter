import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";

export const REPORT_ID = "11111111-1111-4111-8111-111111111111";

export const SECTION_ID = "22222222-2222-4222-8222-222222222222";

export const AUTHOR_ID = "33333333-3333-4333-8333-333333333333";

export const PRODUCT_ID = "44444444-4444-4444-8444-444444444444";

export const PRODUCT_TWO_ID = "88888888-8888-4888-8888-888888888888";

function coreProductRows(): NonNullable<ReportSectionFixture["projects"]> {
  return [
    {
      projectId: PRODUCT_ID,
      projectName: "Core Product",
      trafficLight: "green",
      ownedStages: [
        {
          stageId: "99999999-9999-4999-8999-999999999999",
          stageName: "Build",
          sortOrder: 2,
          status: "green",
        },
        {
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          stageName: "Discovery",
          sortOrder: 1,
          status: "yellow",
        },
      ],
    },
  ];
}

function deliveryItems(): NonNullable<ReportSectionFixture["items"]> {
  return [
    {
      id: "55555555-5555-4555-8555-555555555555",
      projectId: PRODUCT_ID,
      type: "current",
      text: "Closed release blockers",
      tag: "delivery",
      workflowStatus: "done",
      carriedOver: false,
      priorityRank: 1,
    },
    {
      id: "66666666-6666-4666-8666-666666666666",
      projectId: PRODUCT_ID,
      type: "next",
      text: "Prepare rollout notes",
      tag: "delivery",
      workflowStatus: "planned",
      carriedOver: false,
    },
  ];
}

export function makeSection(overrides: ReportSectionFixture = {}): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    authorName: "Alex Lead",
    projects: coreProductRows(),
    items: deliveryItems(),
    ...overrides,
  });
}
