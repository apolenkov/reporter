import { type ReportSectionReadModel } from "@weeklyreport/shared";

import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import type { LeadFormDraftSaveInput } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { AUTOSAVE_SECTION_ID as SECTION_ID } from "./use-lead-form-autosave-harness";

function persistedItem(text: string): ReportSectionReadModel["items"][number] {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    stableId: "44444444-4444-4444-8444-444444444444",
    projectId: "22222222-2222-4222-8222-222222222222",
    activityId: null,
    type: "current",
    text,
    tag: "",
    nextStepText: null,
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: [],
    priorityRank: null,
    pausedReason: null,
  };
}

export function persistedSection(text: string, sectionId = SECTION_ID): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: sectionId,
    projects: [
      {
        projectId: "22222222-2222-4222-8222-222222222222",
        projectName: "Product",
        trafficLight: "green",
        ownedStages: [],
        stageSet: [],
      },
    ],
    items: [persistedItem(text)],
  });
}

export function persistedReply(
  request: LeadFormDraftSaveInput,
  current: ReportSectionReadModel,
): ReportSectionReadModel {
  const item = current.items[0];
  if (!item) throw new Error("Missing persisted fixture item");
  return makeReportSectionFixture({
    ...current,
    version: request.version + 1,
    items: request.items.map((row) => ({
      ...item,
      ...row,
      stageNames: row.stageNames ?? item.stageNames,
      workflowStatus: row.workflowStatus,
      carriedOver: row.carriedOver ?? false,
    })),
  });
}
