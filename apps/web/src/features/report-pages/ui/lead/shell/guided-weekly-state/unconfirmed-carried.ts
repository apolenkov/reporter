import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { CarryCandidate } from "../guided-weekly-flow/guided-weekly-model";

type SectionItem = ReportSectionReadModel["items"][number];

export type UnconfirmedCarried = ReadonlyMap<string, SectionItem>;

const isUnconfirmedInThisWeek = (item: SectionItem): boolean =>
  item.type === "current" &&
  item.carriedOver &&
  item.resolution == null &&
  item.workflowStatus !== "done" &&
  item.workflowStatus !== "paused" &&
  !item.nextStepText?.trim();

/**
 * Records that automatic carry-over placed in this week and the lead has not
 * touched yet: Step 1 may still send them elsewhere. A record with a second
 * occurrence, a plan, a pause or an outcome is already decided.
 */
export function unconfirmedCarried(
  items: readonly SectionItem[],
  settledIds: ReadonlySet<string> | undefined,
): UnconfirmedCarried {
  return new Map(
    items.flatMap((item) => {
      const { stableId } = item;
      if (!stableId || settledIds?.has(stableId) || !isUnconfirmedInThisWeek(item)) return [];
      const repeated = items.some((other) => other !== item && other.stableId === stableId);
      return repeated ? [] : [[stableId, item] as const];
    }),
  );
}

type RecordFields = Pick<
  CarryCandidate,
  "text" | "stageNames" | "priorityRank" | "workflowStatus" | "pausedReason"
>;

// The row shows what Apply changes: this week's record when there is one.
export function recordFields(
  source: RecordFields,
  stored: SectionItem | undefined,
): RecordFields & Pick<CarryCandidate, "storedDestination"> {
  const record = stored ?? source;
  return {
    text: record.text,
    stageNames: record.stageNames,
    priorityRank: record.priorityRank ?? null,
    workflowStatus: record.workflowStatus,
    pausedReason: record.pausedReason ?? null,
    storedDestination: stored ? "current" : null,
  };
}
