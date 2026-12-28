import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import type {
  StatusOverviewItem,
  StatusOverviewModel,
  StatusOverviewUnit,
  VerdictSubject,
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
/** Where an answered work of last week stands in this week's draft. */
export type CarryOutcome = "current" | "next" | "pause" | "done" | "wont_do";

// The open tab travels in the address as `?step=`; anything else is no tab at all.
export function guidedStepFromParam(raw: string | null): GuidedWeeklyStep | null {
  return raw === "carry" || raw === "write" || raw === "preview" ? raw : null;
}

type SectionItem = ReportSectionReadModel["items"][number];

export interface CarriedSummaryItem {
  readonly stableId: string;
  readonly text: string;
  readonly unitName: string;
  readonly stageNames: readonly string[];
  readonly outcome: CarryOutcome;
}

export interface CarryCandidate {
  readonly stableId: string;
  readonly source: "prior-plan" | "last-week" | "open-work";
  readonly unitKey: string;
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly unitName: string;
  readonly periodLabel: string;
  /** Start of the week the record comes from, for the order of the list. */
  readonly weekStart: number;
  readonly text: string;
  readonly stageNames: readonly string[];
  readonly priorityRank?: number | null | undefined;
  readonly workflowStatus: StatusOverviewItem["workflowStatus"];
  readonly pausedReason: string | null;
  /** The record an answer is written for. */
  readonly subject: VerdictSubject;
  readonly openWorkItem?: OpenWorkRegisterItem | undefined;
  readonly batchEligible: boolean;
  readonly carryDisabledReason?: string | null | undefined;
  // Automatic carry-over already placed the work in this week.
  readonly autoCarried: boolean;
}

/**
 * How a row is answered: here, in the full form when its stage is no longer the
 * lead's, or not at all when the form does not know the work either.
 */
export function carryControl(candidate: CarryCandidate): "answer" | "form" | "none" {
  if (candidate.batchEligible) return "answer";
  if (candidate.openWorkItem) return "form";
  return candidate.source === "prior-plan" ? "answer" : "none";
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
  readonly weekStart: number;
}

function subjectOf(item: StatusOverviewItem, text: string): VerdictSubject {
  return { key: item.key, recordId: item.recordId, stableId: item.stableId, text };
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
  const { unit, item, periodLabel, weekStart } = record;
  if (!item.stableId || item.resolution !== null) return null;
  if (!awaitsPriorAnswer(record, item.stableId)) return null;
  const carryDisabledReason = carryStageReason(unit, item.stageNames, record);
  return {
    stableId: item.stableId,
    source: "prior-plan",
    ...unitFields(unit),
    periodLabel,
    weekStart,
    text: item.text,
    stageNames: item.stageNames,
    priorityRank: item.priorityRank ?? null,
    workflowStatus: item.workflowStatus,
    pausedReason: item.pausedReason,
    subject: subjectOf(item, item.text),
    batchEligible: !unit.historical && carryDisabledReason === null,
    carryDisabledReason,
    autoCarried: false,
  };
}

function lastWeekCandidate(entry: UnitRecord): CarryCandidate | null {
  const { unit, item, periodLabel, weekStart, unconfirmed, present } = entry;
  if (unit.historical || !item.stableId) return null;
  const stored = unconfirmed.get(item.stableId);
  const undecided = item.resolution === null && item.workflowStatus !== "done";
  if (!stored && (!undecided || present.has(item.stableId))) return null;
  const record = recordFields(item, stored);
  const carryDisabledReason = carryStageReason(unit, record.stageNames, entry);
  return {
    stableId: item.stableId,
    source: "last-week",
    ...unitFields(unit),
    periodLabel,
    weekStart,
    ...record,
    subject: subjectOf(item, record.text),
    batchEligible: carryDisabledReason === null,
    carryDisabledReason,
  };
}

function collectPredecessorCandidates(
  model: StatusOverviewModel,
  weekStart: number,
  context: CarryContext,
): readonly CarryCandidate[] {
  const periodLabel = model.periods.previouslyPlanned ?? context.t("guided.lastWeekFallback");
  const raw = model.units.flatMap((unit) => {
    const at = (item: StatusOverviewItem) => ({
      ...context,
      unit,
      item,
      periodLabel,
      weekStart,
    });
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

// The source an answer is written from: the work's own report, however old.
function openWorkSubject(
  { occurrence: { item, reportId } }: OpenWorkRegisterItem,
  text: string,
): CarryCandidate["subject"] {
  return {
    key: `open:${item.stableId}`,
    recordId: item.id,
    stableId: item.stableId,
    text,
    prior: { reportId, item },
  };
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
    stableId: item.stableId,
    source: "open-work",
    unitKey,
    unitKind: parent.kind,
    unitId: parent.id,
    unitName: parent.name ?? unit?.name ?? fallbackName,
    periodLabel: entry.periodLabel,
    weekStart: entry.occurrence.periodStart.getTime(),
    ...record,
    subject: openWorkSubject(entry, record.text),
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
  // Start of the immediately preceding week, the newest one of the list.
  readonly lastWeekStart?: number | undefined;
}

function carryContext(model: StatusOverviewModel, options: CarryCandidateOptions): CarryContext {
  const { keptNextIds = new Set<string>(), locale = "en", sectionItems = [] } = options;
  return {
    present: new Set([...existingStableIds(model), ...sectionStableIds(sectionItems)]),
    unconfirmed: unconfirmedCarried(sectionItems),
    keptNextIds,
    t: createTranslatorFor(locale, "leadPeriod"),
    locale,
  };
}

/** Every work of last week and earlier that still waits for the lead's answer. */
export function collectCarryCandidates(
  model: StatusOverviewModel,
  openWorkItems: readonly OpenWorkRegisterItem[],
  options: CarryCandidateOptions = {},
): readonly CarryCandidate[] {
  const context = carryContext(model, options);
  const registered = new Map(openWorkItems.map((entry) => [entry.occurrence.item.stableId, entry]));
  const predecessor = collectPredecessorCandidates(
    model,
    options.lastWeekStart ?? Number.POSITIVE_INFINITY,
    context,
  ).map((candidate) => ({ ...candidate, openWorkItem: registered.get(candidate.stableId) }));
  const seen = new Set(predecessor.map((entry) => entry.stableId));
  const unitByKey = new Map(model.units.map((unit) => [unit.key, unit]));
  const earlier = earlierCandidates(openWorkItems, seen, { ...context, unitByKey });
  return deduplicateByStableId([...predecessor, ...earlier]);
}

export { collectCarriedItems } from "../guided-weekly-state/guided-carried-items";
