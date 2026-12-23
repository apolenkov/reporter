import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { stageDisplayName } from "../../../../../../shared/lib/format/stage-label";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../../../../report-sections";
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
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";

export type GuidedWeeklyStep = "carry" | "write" | "preview";
export type CarryDestination = "current" | "next" | "pause";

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

function carryStageReason(
  unit: StatusOverviewUnit | undefined,
  stageNames: readonly string[],
  t: ReturnType<typeof createTranslatorFor<"leadPeriod">>,
  locale: AppLocale,
): string | null {
  if (!unit || unit.historical || unit.kind !== "product") return null;
  const owned = new Set(unit.stages.map((stage) => stage.name));
  if (stageNames.length === 0) {
    return owned.size === 0 ? t("guided.noStagesForProduct") : t("guided.noStageToCarry");
  }
  const missing = stageNames.filter((stage) => !owned.has(stage));
  if (missing.length === 1) {
    return t("guided.stageMissing", { stage: stageDisplayName(missing[0] ?? "", locale) });
  }
  if (missing.length > 1) {
    return t("guided.stagesMissing", {
      stages: missing.map((stage) => stageDisplayName(stage, locale)).join(", "),
    });
  }
  return null;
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

function priorPlanCandidate(params: {
  readonly unit: StatusOverviewUnit;
  readonly item: StatusOverviewItem;
  readonly periodLabel: string;
  readonly present: ReadonlySet<string>;
  readonly keptNextIds: ReadonlySet<string>;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}): CarryCandidate | null {
  const { unit, item, periodLabel, present, keptNextIds, t, locale } = params;
  if (!item.stableId || item.resolution !== null) return null;
  const pending = item.verdict === "pending" && !present.has(item.stableId);
  const nextUnanswered = item.verdict === "next" && unitNeedsNextAnswer(unit, item, keptNextIds);
  if (!pending && !nextUnanswered) return null;
  const carryDisabledReason = carryStageReason(unit, item.stageNames, t, locale);
  return {
    id: `prior:${item.stableId}`,
    stableId: item.stableId,
    source: "prior-plan",
    unitKey: unit.key,
    unitKind: unit.kind,
    unitId: unit.id,
    unitName: unit.name,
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

function lastWeekCandidate({
  unit,
  item,
  periodLabel,
  unconfirmed,
  present,
  t,
  locale,
}: {
  readonly unit: StatusOverviewUnit;
  readonly item: StatusOverviewItem;
  readonly periodLabel: string;
  readonly unconfirmed: UnconfirmedCarried;
  readonly present: ReadonlySet<string>;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}): CarryCandidate | null {
  if (unit.historical || !item.stableId) return null;
  const stored = unconfirmed.get(item.stableId);
  const undecided = item.resolution === null && item.workflowStatus !== "done";
  if (!stored && (!undecided || present.has(item.stableId))) return null;
  const record = recordFields(item, stored);
  const carryDisabledReason = carryStageReason(unit, record.stageNames, t, locale);
  return {
    id: `last:${item.stableId}`,
    stableId: item.stableId,
    source: "last-week",
    unitKey: unit.key,
    unitKind: unit.kind,
    unitId: unit.id,
    unitName: unit.name,
    periodLabel,
    ...record,
    overviewItem: item,
    batchEligible: carryDisabledReason === null,
    carryDisabledReason,
  };
}

function collectPredecessorCandidates({
  model,
  present,
  unconfirmed,
  keptNextIds,
  t,
  locale,
}: {
  readonly model: StatusOverviewModel;
  readonly present: ReadonlySet<string>;
  readonly unconfirmed: UnconfirmedCarried;
  readonly keptNextIds: ReadonlySet<string>;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}): readonly CarryCandidate[] {
  const periodLabel = model.periods.previouslyPlanned ?? t("guided.lastWeekFallback");
  const raw = model.units.flatMap((unit) => [
    ...unit.columns.priorCommitments.items
      .map((item) =>
        item.stableId && unconfirmed.has(item.stableId)
          ? lastWeekCandidate({ unit, item, periodLabel, unconfirmed, present, t, locale })
          : priorPlanCandidate({ unit, item, periodLabel, present, keptNextIds, t, locale }),
      )
      .filter((entry): entry is CarryCandidate => entry !== null),
    ...unit.columns.lastWeek.items
      .map((item) =>
        lastWeekCandidate({ unit, item, periodLabel, unconfirmed, present, t, locale }),
      )
      .filter((entry): entry is CarryCandidate => entry !== null),
  ]);
  return deduplicateByStableId(raw);
}

function openWorkCandidate({
  entry,
  unitByKey,
  unconfirmed,
  t,
  locale,
}: {
  readonly entry: OpenWorkRegisterItem;
  readonly unitByKey: ReadonlyMap<string, StatusOverviewUnit>;
  readonly unconfirmed: UnconfirmedCarried;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
  readonly locale: AppLocale;
}): CarryCandidate {
  const item = entry.occurrence.item;
  const parent = entry.occurrence.parent;
  const unitKey = `${parent.kind}:${parent.id}`;
  const unit = unitByKey.get(unitKey);
  const fallbackName =
    parent.kind === "product" ? t("guided.productFallback") : t("guided.activityFallback");
  const record = recordFields(
    { ...item, pausedReason: item.pausedReason ?? entry.automaticPauseReason ?? null },
    unconfirmed.get(item.stableId),
  );
  const carryDisabledReason = carryStageReason(unit, record.stageNames, t, locale);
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

export function collectCarryCandidates(
  model: StatusOverviewModel,
  openWorkItems: readonly OpenWorkRegisterItem[],
  options: {
    readonly keptNextIds?: ReadonlySet<string>;
    readonly locale?: AppLocale;
    readonly sectionItems?: readonly SectionItem[];
    // Placed by this step already, so they belong to its summary.
    readonly settledIds?: ReadonlySet<string>;
  } = {},
): {
  readonly all: readonly CarryCandidate[];
  readonly predecessorCount: number;
} {
  const { keptNextIds = new Set<string>(), locale = "en", sectionItems = [], settledIds } = options;
  const t = createTranslatorFor(locale, "leadPeriod");
  const present = new Set([...existingStableIds(model), ...sectionStableIds(sectionItems)]);
  const unconfirmed = unconfirmedCarried(sectionItems, settledIds);
  const predecessor = collectPredecessorCandidates({
    model,
    present,
    unconfirmed,
    keptNextIds: new Set([...keptNextIds, ...(settledIds ?? [])]),
    t,
    locale,
  });
  const seen = new Set(predecessor.map((entry) => entry.stableId));
  const unitByKey = new Map(model.units.map((unit) => [unit.key, unit]));
  const earlier = openWorkItems
    .filter((entry) => {
      const id = entry.occurrence.item.stableId;
      return (!present.has(id) || unconfirmed.has(id)) && !seen.has(id);
    })
    .map((entry) => openWorkCandidate({ entry, unitByKey, unconfirmed, t, locale }));

  return {
    all: deduplicateByStableId([...predecessor, ...earlier]),
    predecessorCount: predecessor.length,
  };
}

export { collectCarriedItems } from "../guided-weekly-state/guided-weekly-carry-support";
