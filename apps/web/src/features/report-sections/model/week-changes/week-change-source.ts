import type { ItemWorkflowStatus, ReportSectionReadModel } from "@weeklyreport/shared";

import { hasCompleteRiskDetails } from "../alarms/risk-completeness";
import { riskCoversStage } from "../stage-ownership/stage-tags";
import {
  type WeekRecordChange,
  weekRecordChanges,
  type WeekRecordSnapshot,
} from "./week-record-changes";

type SectionItem = ReportSectionReadModel["items"][number];
type Section = Pick<ReportSectionReadModel, "risks" | "items">;

function itemHasCoveringRisk(
  section: Pick<ReportSectionReadModel, "risks"> | null,
  item: SectionItem,
): boolean {
  if (!section) return false;
  return section.risks.some((risk) => {
    if (risk.risk.trim().length === 0 || !hasCompleteRiskDetails(risk)) return false;
    if (item.projectId != null) {
      return (
        risk.projectId === item.projectId &&
        item.stageNames.some((stage) => riskCoversStage(risk, stage))
      );
    }
    return item.activityId != null && risk.activityId === item.activityId;
  });
}

function predecessorItem(previous: Section | null, stableId: string | null): SectionItem | null {
  if (!previous || stableId === null) return null;
  const matches = previous.items.filter((item) => item.stableId === stableId);
  return (
    matches.find((item) => item.type === "next" || Boolean(item.nextStepText?.trim())) ??
    matches[0] ??
    null
  );
}

// Carry-over turns last week's next step into this week's planned record, so the
// step, not the finished result it was written under, is what may have changed.
function promisedState(prior: SectionItem): Pick<WeekRecordSnapshot, "text" | "workflowStatus"> {
  const step = prior.type === "current" ? prior.nextStepText?.trim() : undefined;
  return step
    ? { text: step, workflowStatus: "planned" }
    : { text: prior.text, workflowStatus: prior.workflowStatus };
}

export function currentItemWeekChanges({
  item,
  stableId,
  workflowStatus,
  current,
  currentSection,
  previousSection,
}: {
  readonly item: SectionItem;
  readonly stableId: string | null;
  readonly workflowStatus: ItemWorkflowStatus;
  readonly current: boolean;
  readonly currentSection: Pick<ReportSectionReadModel, "risks">;
  readonly previousSection: Section | null;
}): readonly WeekRecordChange[] {
  if (!current || previousSection === null) return [];
  const prior = predecessorItem(previousSection, stableId);
  if (prior === null) return [];
  return weekRecordChanges(
    { ...promisedState(prior), hasRisk: itemHasCoveringRisk(previousSection, prior) },
    {
      text: item.text,
      workflowStatus,
      hasRisk: itemHasCoveringRisk(currentSection, item),
    },
  );
}
