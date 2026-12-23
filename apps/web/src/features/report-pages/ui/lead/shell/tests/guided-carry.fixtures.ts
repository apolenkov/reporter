import { within } from "@testing-library/react";
import type { AuthorReportSectionReadModel, ReportSectionReadModel } from "@weeklyreport/shared";

import { PROJECT_ID } from "./lead-status-overview.fixtures";

type SaveDraft = (
  input: unknown,
  current: ReportSectionReadModel,
) => Promise<AuthorReportSectionReadModel>;

export function serverSortedSaveDraft(
  onSaved?: (section: ReportSectionReadModel) => void,
): SaveDraft {
  return (input, current) => {
    const body = input as { version: number; items: ReportSectionReadModel["items"] };
    const items = body.items
      .map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        stableId: item.stableId ?? crypto.randomUUID(),
      }))
      .toSorted((left, right) => {
        if (left.stableId < right.stableId) return -1;
        return left.stableId > right.stableId ? 1 : 0;
      });
    const next: ReportSectionReadModel = {
      ...current,
      version: body.version + 1,
      items,
    };
    onSaved?.(next);
    return Promise.resolve({
      ...next,
      foreignItems: [],
      foreignRisks: [],
      foreignDecisions: [],
    });
  };
}

export function carryRow(carryStep: HTMLElement, text: string): HTMLElement {
  const row = within(carryStep).getByText(text).closest<HTMLElement>("li");
  if (!row) throw new Error(`Expected carry row for ${text}`);
  return row;
}

export const CARRY_ITEM: ReportSectionReadModel["items"][number] = {
  id: "a0000000-0000-4000-8000-000000000071",
  stableId: "a0000000-0000-4000-8000-000000000072",
  projectId: PROJECT_ID,
  activityId: null,
  type: "current",
  text: "Finish gateway migration",
  tag: "delivery",
  workflowStatus: "in_progress",
  carriedOver: false,
  stageNames: ["Development"],
};
