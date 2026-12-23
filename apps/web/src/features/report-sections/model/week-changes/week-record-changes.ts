import type { ItemWorkflowStatus } from "@weeklyreport/shared";

export interface WeekRecordSnapshot {
  readonly text: string;
  readonly workflowStatus: ItemWorkflowStatus;
  readonly hasRisk: boolean;
}

export type WeekRecordChange =
  | {
      readonly kind: "status";
      readonly from: ItemWorkflowStatus;
      readonly to: ItemWorkflowStatus;
    }
  | { readonly kind: "text" }
  | { readonly kind: "risk-appeared" }
  | { readonly kind: "risk-cleared" };

/** The risk flag appears or clears against the previous week, never both. */
function riskChanges(
  previous: WeekRecordSnapshot,
  current: WeekRecordSnapshot,
): WeekRecordChange[] {
  if (!previous.hasRisk && current.hasRisk) return [{ kind: "risk-appeared" }];
  if (previous.hasRisk && !current.hasRisk) return [{ kind: "risk-cleared" }];
  return [];
}

// Compares the current week's record with its previous-week predecessor using
// only the fields the overview model already holds. No predecessor or no
// difference yields an empty list, so the screen renders no line.
export function weekRecordChanges(
  previous: WeekRecordSnapshot | null | undefined,
  current: WeekRecordSnapshot | null | undefined,
): readonly WeekRecordChange[] {
  if (!previous || !current) return [];
  const changes: WeekRecordChange[] = [];
  if (previous.workflowStatus !== current.workflowStatus) {
    changes.push({ kind: "status", from: previous.workflowStatus, to: current.workflowStatus });
  }
  changes.push(...riskChanges(previous, current));
  if (previous.text.trim() !== current.text.trim()) changes.push({ kind: "text" });
  return changes;
}
