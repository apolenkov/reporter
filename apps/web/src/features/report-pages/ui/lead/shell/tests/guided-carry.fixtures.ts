import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import {
  type AuthorReportSectionReadModel,
  compareReportRecords,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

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
      .toSorted(compareReportRecords);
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

/** The field that shows where one work of last week goes. */
export function destinationField(scope: HTMLElement): HTMLElement {
  return within(scope).getByRole("button", { name: /^Destination: /u });
}

/** The field that answers every marked work at once. */
export function markedField(): HTMLElement {
  return screen.getByRole("button", { name: /^One decision for the marked rows/u });
}

/** The field that asks how a plan of last week went. */
export function outcomeField(text: string): HTMLElement {
  return screen.getByRole("button", { name: `How did it go? ${text}: How did it go?` });
}

/** Opens a field and picks one answer from its list. */
export async function choose(user: UserEvent, field: HTMLElement, answer: string): Promise<void> {
  await user.click(field);
  await user.click(screen.getByRole("menuitem", { name: answer }));
}
