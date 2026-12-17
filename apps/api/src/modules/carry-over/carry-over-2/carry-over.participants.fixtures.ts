import { type ReportSectionReadModel } from "@weeklyreport/shared";

import { leadAlphaId, makeSection, projectAlphaId } from "../carry-over.contract.fixtures";
import { type TargetReportState } from "./carry-over.service";

export type Item = ReportSectionReadModel["items"][number];
type Decision = ReportSectionReadModel["decisions"][number];

export const leadBetaId = "22220000-2222-4222-8222-222222222222";
export const projectBetaId = "dddd0000-dddd-4ddd-8ddd-dddddddddddd";
export const ownerGroupId = "99999999-9999-4999-8999-999999999999";
export const alphaSectionId = "a2a20000-a2a2-4a2a-8a2a-a2a2a2a2a2a2";
export const betaSectionId = "b2b20000-b2b2-4b2b-8b2b-b2b2b2b2b2b2";

export const editableState: TargetReportState = {
  status: "draft",
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
};

function makeProject(projectId: string, projectName: string) {
  return {
    projectId,
    projectName,
    trafficLight: "green" as const,
    ownedStages: [],
    stageSet: [],
    ownerGroupId,
  };
}

export function makeItem(overrides: Partial<Item> & Pick<Item, "type" | "workflowStatus">): Item {
  return {
    id: crypto.randomUUID(),
    stableId: crypto.randomUUID(),
    projectId: projectAlphaId,
    text: "Synthetic item",
    tag: "feature",
    carriedOver: false,
    stageNames: ["Development"],
    ...overrides,
  };
}

export function makeDecision(overrides: Partial<Decision> = {}): Decision {
  return {
    id: crypto.randomUUID(),
    stableId: crypto.randomUUID(),
    productId: projectAlphaId,
    text: "Unresolved synthetic decision",
    owner: "Department Head",
    deadline: null,
    impact: "Needs sign-off",
    resolvedAt: null,
    stageNames: ["Development"],
    ...overrides,
  };
}

export function makeAuthorSection(opts: {
  readonly reportSectionId?: string;
  readonly reportId: string;
  readonly authorId: string;
  readonly status?: "draft" | "submitted";
  readonly version?: number;
  readonly items?: Item[];
  readonly decisions?: Decision[];
  readonly projects?: ReportSectionReadModel["projects"];
}): ReportSectionReadModel {
  const isAlpha = opts.authorId === leadAlphaId;
  const status = opts.status ?? "draft";
  const defaultProject = isAlpha
    ? makeProject(projectAlphaId, "Project Alpha")
    : makeProject(projectBetaId, "Project Beta");

  return makeSection({
    reportSectionId: opts.reportSectionId ?? crypto.randomUUID(),
    reportId: opts.reportId,
    authorId: opts.authorId,
    authorName: isAlpha ? "Lead Alpha" : "Lead Beta",
    status,
    version: opts.version ?? 1,
    submittedAt: status === "submitted" ? new Date("2026-12-16T10:00:00.000Z") : null,
    projects: opts.projects ?? [defaultProject],
    items: opts.items ?? [],
    decisions: opts.decisions ?? [],
  });
}
