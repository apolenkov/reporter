import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { draftSection, OTHER_USER_ID, PROJECT_ID } from "../tests/lead-form-contract-harness.js";

// ---------------------------------------------------------------------------
// getByPeriod — lead cross-author product scoping
// ---------------------------------------------------------------------------
const UNSHARED_PROJECT_ID = "44444444-4444-4444-8444-555555555555";

export const STAGE_BUILD = "55555555-5555-4555-8555-555555555551";

export const STAGE_TEST = "55555555-5555-4555-8555-555555555552";

export const OTHER_GROUP_ID = "66666666-6666-4666-8666-666666666662";

type SectionProject = ReportSectionReadModel["projects"][number];
type SectionItem = ReportSectionReadModel["items"][number];

function sharedProject(): SectionProject {
  return {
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
  };
}

function unsharedProject(): SectionProject {
  return {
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
  };
}

function inProgressItem(
  content: Pick<SectionItem, "projectId" | "type" | "text" | "tag">,
): SectionItem {
  return {
    ...content,
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
  };
}

function sharedAndSecretItems(): ReportSectionReadModel["items"] {
  return [
    inProgressItem({
      projectId: PROJECT_ID,
      type: "current",
      text: "Shared current",
      tag: "feature",
    }),
    inProgressItem({ projectId: PROJECT_ID, type: "next", text: "Shared next", tag: "plan" }),
    inProgressItem({
      projectId: UNSHARED_PROJECT_ID,
      type: "current",
      text: "Secret current",
      tag: "feature",
    }),
    inProgressItem({
      projectId: UNSHARED_PROJECT_ID,
      type: "next",
      text: "Secret next",
      tag: "plan",
    }),
  ];
}

function sharedAndSecretRisks(): ReportSectionReadModel["risks"] {
  return [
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
  ];
}

function openDecision(
  productId: string | null,
  text: string,
): ReportSectionReadModel["decisions"][number] {
  return {
    productId,
    text,
    owner: "o",
    impact: "i",
    deadline: null,
    stageNames: ["Development"],
  };
}

// A foreign section (authored by OTHER_USER_ID) on TWO products: PROJECT_ID is
// shared with the viewer, UNSHARED_PROJECT_ID is the author's alone.
export function foreignSectionWithTwoProducts(): ReportSectionReadModel {
  return {
    ...structuredClone(draftSection),
    authorId: OTHER_USER_ID,
    authorName: "Lead 2",
    projects: [sharedProject(), unsharedProject()],
    referencedProjects: [{ projectId: UNSHARED_PROJECT_ID, projectName: "Secret Beta" }],
    items: sharedAndSecretItems(),
    risks: sharedAndSecretRisks(),
    decisions: [
      openDecision(PROJECT_ID, "Shared decision"),
      openDecision(UNSHARED_PROJECT_ID, "Secret decision"),
      // A cross-cutting decision with no product scope (productId null). It has
      // no shared product identity, so the co-lead filter drops it.
      openDecision(null, "Cross-cutting decision"),
    ],
  };
}
