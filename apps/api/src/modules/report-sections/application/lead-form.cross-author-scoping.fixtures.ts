import type { ReportSectionReadModel } from "@weeklyreport/shared";

import {
  draftSection,
  OTHER_USER_ID,
  PROJECT_ID,
} from "./__tests__/lead-form-contract-harness.js";

// ---------------------------------------------------------------------------
// getByPeriod — lead cross-author product scoping
// ---------------------------------------------------------------------------
const UNSHARED_PROJECT_ID = "44444444-4444-4444-8444-555555555555";

export const STAGE_BUILD = "55555555-5555-4555-8555-555555555551";

export const STAGE_TEST = "55555555-5555-4555-8555-555555555552";

export const OTHER_GROUP_ID = "66666666-6666-4666-8666-666666666662";

// A foreign section (authored by OTHER_USER_ID) on TWO products: PROJECT_ID is
// shared with the viewer, UNSHARED_PROJECT_ID is the author's alone.
export function foreignSectionWithTwoProducts(): ReportSectionReadModel {
  return {
    ...structuredClone(draftSection),
    authorId: OTHER_USER_ID,
    authorName: "Lead 2",
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Shared Alpha",
        trafficLight: "green",
        ownedStages: [
          {
            stageId: STAGE_BUILD,
            stageName: "Build",
            sortOrder: 0,
            status: "green",
          },
        ],
        stageSet: [{ stageId: STAGE_BUILD, stageName: "Build", sortOrder: 0 }],
        ownerGroupId: "66666666-6666-4666-8666-666666666661",
      },
      {
        projectId: UNSHARED_PROJECT_ID,
        projectName: "Secret Beta",
        trafficLight: "red",
        ownedStages: [
          {
            stageId: STAGE_TEST,
            stageName: "Test",
            sortOrder: 1,
            status: "red",
          },
        ],
        stageSet: [{ stageId: STAGE_TEST, stageName: "Test", sortOrder: 1 }],
        ownerGroupId: "66666666-6666-4666-8666-666666666662",
      },
    ],
    referencedProjects: [
      { projectId: UNSHARED_PROJECT_ID, projectName: "Secret Beta" },
    ],
    items: [
      {
        projectId: PROJECT_ID,
        type: "current",
        text: "Shared current",
        tag: "feature",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
      {
        projectId: PROJECT_ID,
        type: "next",
        text: "Shared next",
        tag: "plan",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
      {
        projectId: UNSHARED_PROJECT_ID,
        type: "current",
        text: "Secret current",
        tag: "feature",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
      {
        projectId: UNSHARED_PROJECT_ID,
        type: "next",
        text: "Secret next",
        tag: "plan",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
    ],
    risks: [
      {
        projectId: PROJECT_ID,
        risk: "Shared risk",
        impact: "i",
        mitigation: "m",
        severity: "at-risk",
        stageNames: ["Development"],
      },
      {
        projectId: UNSHARED_PROJECT_ID,
        risk: "Secret risk",
        impact: "i",
        mitigation: "m",
        severity: "blocked",
        stageNames: ["Development"],
      },
    ],
    decisions: [
      {
        productId: PROJECT_ID,
        text: "Shared decision",
        owner: "o",
        impact: "i",
        deadline: null,
        stageNames: ["Development"],
      },
      {
        productId: UNSHARED_PROJECT_ID,
        text: "Secret decision",
        owner: "o",
        impact: "i",
        deadline: null,
        stageNames: ["Development"],
      },
      // A cross-cutting decision with no product scope (productId null). It has
      // no shared product identity, so the co-lead filter drops it.
      {
        productId: null,
        text: "Cross-cutting decision",
        owner: "o",
        impact: "i",
        deadline: null,
        stageNames: ["Development"],
      },
    ],
  };
}
