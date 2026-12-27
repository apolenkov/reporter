import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import {
  type AuthorReportSectionReadModel,
  compareReportRecords,
  type LeadOpenWorkHistoryOccurrence,
  type ReportSectionReadModel,
  type ResolvePlanInput,
} from "@weeklyreport/shared";
import { type Mock, vi } from "vitest";

import { WON_T_DO_RESOLUTION } from "../../../../../report-sections/model/status-overview-next-step/status-overview.fixtures";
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

const CARRY_STABLE_ID = "a0000000-0000-4000-8000-000000000072";

export const CARRY_ITEM: ReportSectionReadModel["items"][number] = {
  id: "a0000000-0000-4000-8000-000000000071",
  stableId: CARRY_STABLE_ID,
  projectId: PROJECT_ID,
  activityId: null,
  type: "current",
  text: "Finish gateway migration",
  tag: "delivery",
  workflowStatus: "in_progress",
  carriedOver: false,
  stageNames: ["Development"],
};

/** The one field of a row: what became of this work. */
export function answerField(text: string): HTMLElement {
  return screen.getByRole("button", { name: `What about it? ${text}: What about it?` });
}

export function queryAnswerFields(): readonly HTMLElement[] {
  return screen.queryAllByRole("button", { name: /^What about it\? /u });
}

/** The field that answers every marked work at once. */
export function markedField(): HTMLElement {
  return screen.getByRole("button", { name: /^One answer for the marked works/u });
}

/** Opens a field and picks one answer from its list. */
export async function choose(user: UserEvent, field: HTMLElement, answer: string): Promise<void> {
  await user.click(field);
  await user.click(screen.getByRole("menuitem", { name: answer }));
}

type Item = ReportSectionReadModel["items"][number];

/** A work of a week older than the predecessor. */
export function openWorkOf(
  item: Partial<Item>,
  week: { readonly reportId: string; readonly start: string; readonly end: string } = {
    reportId: "a0000000-0000-4000-8000-000000000083",
    start: "2026-08-17",
    end: "2026-08-23",
  },
): LeadOpenWorkHistoryOccurrence {
  const periodStart = new Date(`${week.start}T00:00:00.000Z`);
  return {
    source: "published",
    reportId: week.reportId,
    reportSectionId: "a0000000-0000-4000-8000-000000000084",
    periodStart,
    periodEnd: new Date(`${week.end}T00:00:00.000Z`),
    parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
    item: {
      ...CARRY_ITEM,
      stableId: CARRY_STABLE_ID,
      ...item,
    } as LeadOpenWorkHistoryOccurrence["item"],
  };
}

const CREATED_AS = {
  done: { type: "current", workflowStatus: "done" },
  continue: { type: "current", workflowStatus: "in_progress" },
  plan_next: { type: "next", workflowStatus: "planned" },
  wont_do: { type: "current" },
} as const;

export type ResolvePlan = (input: unknown, section: ReportSectionReadModel) => Promise<unknown>;

/** Answers a plan command the way the server does: one record of the open week per work. */
export function planServer(sources: readonly Item[]): Mock<ResolvePlan> {
  return vi.fn<ResolvePlan>((input, section) => {
    const { source, outcome, reason } = input as ResolvePlanInput;
    const current = section.items.find((item) => item.id === source.recordId);
    const record = current ?? sources.find((item) => item.id === source.recordId);
    if (!record) return Promise.reject(new Error("The prior plan is not available."));
    const saved: Item = {
      ...record,
      id: current?.id ?? crypto.randomUUID(),
      carriedOver: false,
      ...(outcome === "wont_do"
        ? { resolution: { ...WON_T_DO_RESOLUTION, reason: reason ?? "" } }
        : { pausedReason: null }),
      ...CREATED_AS[outcome],
    };
    return Promise.resolve({
      stableId: record.stableId,
      replayed: false,
      section: {
        ...section,
        version: section.version + 1,
        items: [...section.items.filter((item) => item !== current), saved],
      },
    });
  });
}
