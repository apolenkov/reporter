import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { DecisionEntry, KanbanItem, RiskEntry } from "../../../report-sections";
import { persistableItemStatusToWorkflow } from "../../../report-sections";
import type { GridRowEditableRef } from "./slide-grid-rows";

type SectionItem = ReportSectionReadModel["items"][number];
type SectionRisk = ReportSectionReadModel["risks"][number];
type SectionDecision = ReportSectionReadModel["decisions"][number];

function itemParentFields(item: KanbanItem) {
  if (item.activityId) {
    return { projectId: null, activityId: item.activityId, stageNames: [] as string[] };
  }
  return {
    projectId: item.productId === "" ? null : (item.productId ?? null),
    activityId: null,
    stageNames: item.stageNames,
  };
}

function editedItem(existing: SectionItem, item: KanbanItem): SectionItem {
  const workflowStatus = persistableItemStatusToWorkflow(item.status);
  // A next-period commitment is persisted only for unfinished current work,
  // so an edited next step must be carried through here (and cleared when
  // the row is completed or moved).
  const keepsNextStep = existing.type === "current" && workflowStatus !== "done";
  return {
    ...existing,
    ...itemParentFields(item),
    text: item.text,
    workflowStatus,
    priorityRank: item.priorityRank ?? null,
    pausedReason: workflowStatus === "paused" ? (item.pausedReason ?? null) : null,
    nextStepText: keepsNextStep ? (item.nextStepText ?? null) : null,
  };
}

export function applySlideInlineItemEdit(
  section: ReportSectionReadModel,
  stableId: string,
  item: KanbanItem,
): ReportSectionReadModel {
  return {
    ...section,
    items: section.items.map((existing) =>
      existing.stableId === stableId ? editedItem(existing, item) : existing,
    ),
  };
}

function editedRisk(existing: SectionRisk, risk: RiskEntry): SectionRisk {
  const parentFields = risk.activityId
    ? {
        projectId: null,
        activityId: risk.activityId,
        stageNames: [] as string[],
      }
    : {
        projectId: risk.productId || null,
        activityId: null,
        stageNames: risk.stageNames,
      };
  return {
    ...existing,
    ...parentFields,
    risk: risk.text,
    impact: risk.impact,
    mitigation: risk.mitigation,
    severity: risk.severity,
  };
}

export function applySlideInlineRiskEdit(
  section: ReportSectionReadModel,
  stableId: string,
  risk: RiskEntry,
): ReportSectionReadModel {
  return {
    ...section,
    risks: section.risks.map((existing) =>
      existing.stableId === stableId ? editedRisk(existing, risk) : existing,
    ),
  };
}

function editedDecision(existing: SectionDecision, decision: DecisionEntry): SectionDecision {
  const parentFields = decision.activityId
    ? {
        productId: null,
        activityId: decision.activityId,
        stageNames: [] as string[],
      }
    : {
        productId: decision.productId || null,
        activityId: null,
        stageNames: decision.stageNames,
      };
  return {
    ...existing,
    ...parentFields,
    text: decision.text,
    owner: decision.owner,
    impact: decision.impact,
    deadline: decision.deadline ? new Date(decision.deadline) : null,
  };
}

export function applySlideInlineDecisionEdit(
  section: ReportSectionReadModel,
  stableId: string,
  decision: DecisionEntry,
): ReportSectionReadModel {
  return {
    ...section,
    decisions: section.decisions.map((existing) =>
      existing.stableId === stableId ? editedDecision(existing, decision) : existing,
    ),
  };
}

export function deleteSlideInlineRecord(
  section: ReportSectionReadModel,
  ref: GridRowEditableRef,
): ReportSectionReadModel {
  switch (ref.kind) {
    case "item":
      return {
        ...section,
        items: section.items.filter((item) => item.stableId !== ref.stableId),
      };
    case "risk":
      return {
        ...section,
        risks: section.risks.filter((risk) => risk.stableId !== ref.stableId),
      };
    case "decision":
      return {
        ...section,
        decisions: section.decisions.filter((decision) => decision.stableId !== ref.stableId),
      };
  }
}
