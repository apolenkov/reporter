import { act, screen } from "@testing-library/react";
import type { MyHistoryEntry } from "@weeklyreport/shared";

import { makeLeadFormSectionFixture } from "../lead-form-loaded-inputs/lead-form-test-fixtures";

export const SECTION_ID = "11111111-1111-4111-8111-111111111111";

export const REPORT_ID = "33333333-3333-4333-8333-333333333333";

const PROJECT_ID = "22222222-2222-4222-8222-222222222222";

export const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";

export const CO_OWNER_ID = "55555555-5555-4555-8555-555555555555";

// Unique foreign strings so a DOM/cache leak is unambiguous.
export const FOREIGN_DECISION_TEXT = "ForeignDecisionXYZ";

export const FOREIGN_RISK_TEXT = "ForeignRiskXYZ";

export const FOREIGN_ITEM_TEXT = "ForeignItemXYZ";

export const CO_OWNER_NAME = "Cohen Owner";

export function keyFor(userId: string, reportId: string): string {
  return `leadRecordVisibility:${userId}:${reportId}`;
}

function makeSectionImpl() {
  return makeLeadFormSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Shared Product",
        trafficLight: "green" as const,
        ownedStages: [
          {
            stageId: "88888888-8888-4888-8888-888888888888",
            stageName: "Development",
            sortOrder: 3,
          },
        ],
        // Product stage set includes own Development and co-lead Testing so the
        // foreign Testing stage can render as a locked chip in Everyone mode.
        stageSet: [
          {
            stageId: "88888888-8888-4888-8888-888888888888",
            stageName: "Development",
            sortOrder: 3,
          },
          {
            stageId: "99999999-9999-4999-8999-999999999999",
            stageName: "Testing",
            sortOrder: 4,
          },
        ],
      },
    ],
    items: [
      {
        id: "66666666-6666-4666-8666-666666666666",
        projectId: PROJECT_ID,
        type: "current" as const,
        text: "OwnItemABC",
        stageNames: ["Development"],
        tag: "tag",
        workflowStatus: "in_progress" as const,
        carriedOver: false,
      },
    ],
    decisions: [
      {
        id: "77777777-7777-4777-8777-777777777777",
        productId: PROJECT_ID,
        text: "OwnDecisionABC",
        stageNames: ["Development"],
        owner: "Test Lead",
        impact: "Impact",
      },
    ],
  });
}
export function makeSection(): ReturnType<typeof makeSectionImpl> {
  return makeSectionImpl();
}

// Status-only row: co-lead red "Testing" (unassigned for this lead). Health
// folds it in via the always-fetched status read in both toggle states.
const FOREIGN_STAGE = "Testing";

export const STATUS_ONLY_ROW = {
  projectId: PROJECT_ID,
  projectName: "Shared Product",
  authorId: CO_OWNER_ID,
  authorInitials: "CO",
  stageNames: [FOREIGN_STAGE],
  stages: [{ stageName: FOREIGN_STAGE, status: "red" as const }],
};

// One full-content row (Everyone read): the co-owner's item/risk/decision text
// + their full name. Mirrors the backend CrossAuthorSectionRow shape consumed
// by the mapForeign* mappers.
export const FULL_CONTENT_ROW = {
  authorId: CO_OWNER_ID,
  authorName: CO_OWNER_NAME,
  items: [
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      projectId: PROJECT_ID,
      type: "current",
      text: FOREIGN_ITEM_TEXT,
      workflowStatus: "in_progress",
      stageNames: [FOREIGN_STAGE],
    },
  ],
  risks: [
    {
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      projectId: PROJECT_ID,
      risk: FOREIGN_RISK_TEXT,
      impact: "Foreign impact",
      mitigation: "Foreign mitigation",
      severity: "blocked",
      stageNames: [FOREIGN_STAGE],
    },
  ],
  decisions: [
    {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      productId: PROJECT_ID,
      text: FOREIGN_DECISION_TEXT,
      owner: CO_OWNER_NAME,
      impact: "Foreign decision impact",
      deadline: null,
      stageNames: [FOREIGN_STAGE],
    },
  ],
};

export interface BuildOpts {
  seedEveryone?: boolean;
  seedHistory?: boolean;
}

export function makeHistoryEntry(): MyHistoryEntry {
  return {
    sectionId: SECTION_ID,
    reportId: REPORT_ID,
    periodStart: new Date("2026-08-03T00:00:00.000Z"),
    periodEnd: new Date("2026-08-09T00:00:00.000Z"),
    reportStatus: "draft",
    sectionStatus: "draft",
    archived: false,
    submittedAt: null,
    publishedAt: null,
    itemCount: 1,
    riskCount: 0,
    decisionCount: 1,
    priorityCount: 0,
    productCount: 1,
  };
}

export async function clickEveryone(): Promise<void> {
  const everyone = await screen.findByRole("button", { name: "Everyone" });
  act(() => {
    everyone.click();
  });
}

export function clickMineOnly(): void {
  const mine = screen.getByRole("button", { name: "Mine only" });
  act(() => {
    mine.click();
  });
}
