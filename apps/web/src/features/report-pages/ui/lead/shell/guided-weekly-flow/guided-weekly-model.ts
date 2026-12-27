import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../../../../report-sections";
import { carryStageReason } from "../guided-weekly-state/guided-carry-stage-reason";
import {
  deduplicateByStableId,
  existingStableIds,
  sectionStableIds,
} from "../guided-weekly-state/guided-weekly-carry-support";
import {
  recordFields,
  type UnconfirmedCarried,
  unconfirmedCarried,
} from "../guided-weekly-state/unconfirmed-carried";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";

export type GuidedWeeklyStep = "carry" | "write" | "preview";
export type CarryDestination = "current" | "next" | "pause";

// The open tab travels in the address as `?step=`; anything else is no tab at all.
export function guidedStepFromParam(raw: string | null): GuidedWeeklyStep | null {
  return raw === "carry" || raw === "write" || raw === "preview" ? raw : null;
}

export interface CarryTally {
  readonly current: number;
  readonly next: number;
  readonly pause: number;
}

type SectionItem = ReportSectionReadModel["items"][number];

export interface CarriedSummaryItem {
  readonly stableId: string;
  readonly text: string;
  readonly unitName: string;
  readonly stageNames: readonly string[];
  readonly destination: CarryDestination;
}

export interface CarryCandidate {
  readonly id: string;
  readonly stableId: string;
  readonly source: "prior-plan" | "last-week" | "open-work";
  readonly unitKey: string;
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly unitName: string;
  readonly periodLabel: string;
  readonly text: string;
  readonly stageNames: readonly string[];
  readonly priorityRank?: number | null | undefined;
  readonly workflowStatus: StatusOverviewItem["workflowStatus"];
  readonly pausedReason: string | null;
  readonly overviewItem?: StatusOverviewItem | undefined;
  readonly openWorkItem?: OpenWorkRegisterItem | undefined;
  readonly batchEligible: boolean;
  readonly carryDisabledReason?: string | null | undefined;
  // `current` when automatic carry-over already placed the row in this week.
  readonly storedDestination: "current" | null;
}

function unitNeedsNextAnswer(
  unit: StatusOverviewUnit,
  item: StatusOverviewItem,
  keptNextStableIds: ReadonlySet<string>,
): boolean {
  if (!item.stableId || keptNextStableIds.has(item.stableId)) return false;
  const inCurrent = unit.columns.currentWeek.items.some((row) => row.stableId === item.stableId);
  if (inCurrent) return false;
  const nextRow = unit.columns.nextWeek.items.find((row) => row.stableId === item.stableId);
  if (!nextRow) return false;
  return !nextRow.outcomeHistory.some(
    (event) => event.outcome === "plan_next" && event.afterState.type === "next",
  );
}

interface CarryContext {
  readonly present: ReadonlySet<string>;
  readonly unconfirmed: UnconfirmedCarried;
  readonly keptNextIds: ReadonlySet<string>;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}

interface UnitRecord extends CarryContext {
  readonly unit: StatusOverviewUnit;
  readonly item: StatusOverviewItem;
  readonly periodLabel: string;
}

function unitFields(unit: StatusOverviewUnit) {
  return { unitKey: unit.key, unitKind: unit.kind, unitId: unit.id, unitName: unit.name };
}

function awaitsPriorAnswer(
  { unit, item, present, keptNextIds }: UnitRecord,
  stableId: string,
): boolean {
  if (item.verdict === "pending" && !present.has(stableId)) return true;
  return item.verdict === "next" && unitNeedsNextAnswer(unit, item, keptNextIds);
}

function priorPlanCandidate(record: UnitRecord): CarryCandidate | null {
  const { unit, item, periodLabel } = record;
  if (!item.stableId || item.resolution !== null) return null;
  if (!awaitsPriorAnswer(record, item.stableId)) return null;
  const carryDisabledReason = carryStageReason(unit, item.stageNames, record);
  return {
    id: `prior:${item.stableId}`,
    stableId: item.stableId,
    source: "prior-plan",
    ...unitFields(unit),
    periodLabel,
    text: item.text,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason,
    overviewItem: { ...item, verdict: "pending" },
    batchEligible: !unit.historical && carryDisabledReason === null,
    carryDisabledReason,
    storedDestination: null,
  };
}

function lastWeekCandidate(entry: UnitRecord): CarryCandidate | null {
  const { unit, item, periodLabel, unconfirmed, present } = entry;
  if (unit.historical || !item.stableId) return null;
  const stored = unconfirmed.get(item.stableId);
  const undecided = item.resolution === null && item.workflowStatus !== "done";
  if (!stored && (!undecided || present.has(item.stableId))) return null;
  const record = recordFields(item, stored);
  const carryDisabledReason = carryStageReason(unit, record.stageNames, entry);
  return {
    id: `last:${item.stableId}`,
    stableId: item.stableId,
    source: "last-week",
    ...unitFields(unit),
    periodLabel,
    ...record,
    overviewItem: item,
    batchEligible: carryDisabledReason === null,
    carryDisabledReason,
  };
}

function collectPredecessorCandidates(
  model: StatusOverviewModel,
  context: CarryContext,
): readonly CarryCandidate[] {
  const periodLabel = model.periods.previouslyPlanned ?? context.t("guided.lastWeekFallback");
  const raw = model.units.flatMap((unit) => {
    const at = (item: StatusOverviewItem) => ({ ...context, unit, item, periodLabel });
    return [
      ...unit.columns.priorCommitments.items
        .map((item) =>
          item.stableId && context.unconfirmed.has(item.stableId)
            ? lastWeekCandidate(at(item))
            : priorPlanCandidate(at(item)),
        )
        .filter((entry): entry is CarryCandidate => entry !== null),
      ...unit.columns.lastWeek.items
        .map((item) => lastWeekCandidate(at(item)))
        .filter((entry): entry is CarryCandidate => entry !== null),
    ];
  });
  return deduplicateByStableId(raw);
}

interface OpenWorkContext extends CarryContext {
  readonly unitByKey: ReadonlyMap<string, StatusOverviewUnit>;
}

function openWorkCandidate(entry: OpenWorkRegisterItem, context: OpenWorkContext): CarryCandidate {
  const { item, parent } = entry.occurrence;
  const { t } = context;
  const unitKey = `${parent.kind}:${parent.id}`;
  const unit = context.unitByKey.get(unitKey);
  const fallbackName =
    parent.kind === "product" ? t("guided.productFallback") : t("guided.activityFallback");
  const record = recordFields(
    { ...item, pausedReason: item.pausedReason ?? entry.automaticPauseReason ?? null },
    context.unconfirmed.get(item.stableId),
  );
  const carryDisabledReason = carryStageReason(unit, record.stageNames, context);
  return {
    id: `open:${item.stableId}`,
    stableId: item.stableId,
    source: "open-work",
    unitKey,
    unitKind: parent.kind,
    unitId: parent.id,
    unitName: parent.name ?? unit?.name ?? fallbackName,
    periodLabel: entry.periodLabel,
    ...record,
    openWorkItem: entry,
    batchEligible: unit !== undefined && !unit.historical && carryDisabledReason === null,
    carryDisabledReason,
  };
}

// Older open work that neither the report nor the predecessor week already lists.
function earlierCandidates(
  openWorkItems: readonly OpenWorkRegisterItem[],
  seen: ReadonlySet<string>,
  context: OpenWorkContext,
): readonly CarryCandidate[] {
  return openWorkItems
    .filter((entry) => {
      const id = entry.occurrence.item.stableId;
      return (!context.present.has(id) || context.unconfirmed.has(id)) && !seen.has(id);
    })
    .map((entry) => openWorkCandidate(entry, context));
}

interface CarryCandidateOptions {
  readonly keptNextIds?: ReadonlySet<string>;
  readonly locale?: AppLocale;
  readonly sectionItems?: readonly SectionItem[];
  // Placed by this step already, so they belong to its summary.
  readonly settledIds?: ReadonlySet<string>;
}

export function collectCarryCandidates(
  model: StatusOverviewModel,
  openWorkItems: readonly OpenWorkRegisterItem[],
  options: CarryCandidateOptions = {},
): {
  readonly all: readonly CarryCandidate[];
  readonly predecessorCount: number;
} {
  const { keptNextIds = new Set<string>(), locale = "en", sectionItems = [], settledIds } = options;
  const context: CarryContext = {
    present: new Set([...existingStableIds(model), ...sectionStableIds(sectionItems)]),
    unconfirmed: unconfirmedCarried(sectionItems, settledIds),
    keptNextIds: new Set([...keptNextIds, ...(settledIds ?? [])]),
    t: createTranslatorFor(locale, "leadPeriod"),
    locale,
  };
  const predecessor = collectPredecessorCandidates(model, context);
  const seen = new Set(predecessor.map((entry) => entry.stableId));
  const unitByKey = new Map(model.units.map((unit) => [unit.key, unit]));
  const earlier = earlierCandidates(openWorkItems, seen, { ...context, unitByKey });

  return {
    all: deduplicateByStableId([...predecessor, ...earlier]),
    predecessorCount: predecessor.length,
  };
}

export { collectCarriedItems } from "../guided-weekly-state/guided-carried-items";
