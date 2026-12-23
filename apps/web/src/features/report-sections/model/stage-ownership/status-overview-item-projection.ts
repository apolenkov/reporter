// Projection of one section record into its Overview row: identity, planned
// step, permissions, continuity and verdict. Column building lives beside it.
import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { itemStatusRiskText } from "../lead-actions/lead-item-status-patch";
import type {
  StatusOverviewItem,
  StatusOverviewProjectionSource,
  StatusOverviewSection,
  StatusOverviewUnitKind,
} from "../status-overview-next-step/status-overview";
import { priorVerdictState } from "../status-overview-next-step/status-overview-verdict";
import { currentItemWeekChanges } from "../week-changes/week-change-source";

type SectionItem = ReportSectionReadModel["items"][number];

export function statusOverviewItemParent(
  item: SectionItem,
): { kind: StatusOverviewUnitKind; id: string } | null {
  if (item.projectId != null) return { kind: "product", id: item.projectId };
  if (item.activityId != null) return { kind: "activity", id: item.activityId };
  return null;
}

export function hasNextCommitment(item: SectionItem): boolean {
  return item.type === "next" || Boolean(item.nextStepText?.trim());
}

export function stableIdentity(item: SectionItem): string | null {
  return item.stableId?.length ? item.stableId : null;
}

function priorContinuity(
  item: SectionItem,
  input: StatusOverviewProjectionSource,
  priorIds: ReadonlySet<string>,
): StatusOverviewItem["continuity"] {
  if (input.previousPlan.availability !== "available") return null;
  const stableId = stableIdentity(item);
  return stableId !== null && priorIds.has(stableId) ? "continued" : "unplanned";
}

interface PlanFacts {
  readonly source: StatusOverviewItem["source"];
  readonly stableId: string | null;
  readonly recordId: string | null;
  readonly resolution: NonNullable<SectionItem["resolution"]> | null;
}

export interface ItemProjectionContext {
  readonly historicalResult?: boolean;
  readonly input: StatusOverviewProjectionSource;
  readonly priorIds: ReadonlySet<string>;
  /** The selected week's record per `stableId`; Current wins over Next. */
  readonly currentByStableId: ReadonlyMap<string, SectionItem>;
  readonly previous: StatusOverviewSection | null;
}

function canResolvePlan(
  { source, stableId, recordId, resolution }: PlanFacts,
  input: StatusOverviewProjectionSource,
  currentStableIds: ReadonlyMap<string, SectionItem>,
): boolean {
  if (!input.currentItemsEditable || stableId === null || recordId === null || resolution != null)
    return false;
  return source !== "previous" || !currentStableIds.has(stableId);
}

function canEditItem(facts: PlanFacts, input: StatusOverviewProjectionSource): boolean {
  return (
    input.currentItemsEditable &&
    facts.recordId !== null &&
    facts.source !== "previous" &&
    facts.resolution == null
  );
}

/** The per-item facts every other decision is derived from. */
interface DerivedItem {
  readonly facts: PlanFacts;
  readonly stableId: string | null;
  readonly nextStep: string | null;
  readonly workflowStatus: StatusOverviewItem["workflowStatus"];
}

function deriveItemFacts(
  item: SectionItem,
  source: StatusOverviewItem["source"],
  context: ItemProjectionContext,
): DerivedItem {
  const stableId = stableIdentity(item);
  const nextStep = projectedStep(item, source, context.historicalResult);
  return {
    facts: { source, stableId, recordId: item.id ?? null, resolution: item.resolution ?? null },
    stableId,
    nextStep,
    workflowStatus: overviewWorkflowStatus(item, nextStep),
  };
}

function editTargetFor(
  item: SectionItem,
  derived: DerivedItem,
  input: StatusOverviewProjectionSource,
): StatusOverviewItem["editTarget"] {
  const { facts, nextStep } = derived;
  if (facts.recordId === null || !canEditItem(facts, input)) return null;
  return {
    recordId: facts.recordId,
    source: item.type,
    ...(nextStep && facts.source === "next" ? { focusNextStep: true } : {}),
  };
}

function overviewWorkflowStatus(
  item: SectionItem,
  nextStep: string | null,
): StatusOverviewItem["workflowStatus"] {
  return nextStep && item.workflowStatus !== "paused" ? "planned" : item.workflowStatus;
}

function canRestorePlan(
  { source, stableId, recordId, resolution }: PlanFacts,
  input: StatusOverviewProjectionSource,
): boolean {
  return (
    input.currentItemsEditable &&
    source !== "previous" &&
    stableId !== null &&
    recordId !== null &&
    resolution != null
  );
}

function verdictField(
  prior: SectionItem,
  linked: SectionItem | null,
): Pick<StatusOverviewItem, "verdict"> {
  const verdict = priorVerdictState(prior, linked, true);
  return verdict === null ? {} : { verdict };
}

/** Only the live Previous column compares against the current week. */
function verdictFields(
  item: SectionItem,
  source: StatusOverviewItem["source"],
  context: ItemProjectionContext,
): Pick<StatusOverviewItem, "verdict"> {
  const stableId = stableIdentity(item);
  if (context.historicalResult || source !== "previous" || stableId === null) return {};
  return verdictField(item, context.currentByStableId.get(stableId) ?? null);
}

function statusInputFields(
  item: SectionItem,
  derived: DerivedItem,
  input: StatusOverviewProjectionSource,
) {
  const source = derived.facts.source;
  const nextStep = derived.nextStep;
  return {
    nextStepText: source === "current" ? (item.nextStepText ?? null) : null,
    statusRiskText:
      source === "previous" || nextStep !== null
        ? null
        : itemStatusRiskText(input.currentSection, item),
  };
}

function projectedStep(
  item: SectionItem,
  source: StatusOverviewItem["source"],
  historical: boolean | undefined,
) {
  return !historical && source !== "current" && item.type === "current"
    ? (item.nextStepText ?? null)
    : null;
}

/** Only a live Current row still awaiting its carried-over confirmation asks. */
function needsItemConfirmation(source: StatusOverviewItem["source"], item: SectionItem): boolean {
  return source === "current" && item.type === "current" && item.carriedOver;
}

function continuityField(
  source: StatusOverviewItem["source"],
  item: SectionItem,
  context: ItemProjectionContext,
): StatusOverviewItem["continuity"] {
  return source === "current" ? priorContinuity(item, context.input, context.priorIds) : null;
}

/** The row's action buttons: resolving or restoring the carried-over plan. */
function permissionFields(
  facts: PlanFacts,
  context: ItemProjectionContext,
): Pick<StatusOverviewItem, "canResolve" | "canRestore"> {
  return {
    canResolve:
      !context.historicalResult && canResolvePlan(facts, context.input, context.currentByStableId),
    canRestore: canRestorePlan(facts, context.input),
  };
}

/** The column a row is projected for and its position there. */
export interface ItemProjection {
  readonly source: StatusOverviewItem["source"];
  readonly index: number;
}

/** The record's own content, replaced by the planned step where one is shown. */
function contentFields(item: SectionItem, nextStep: string | null) {
  return {
    text: nextStep ?? item.text,
    tag: item.tag,
    stageNames: item.stageNames,
    ...(nextStep === null && item.priorityRank != null ? { priorityRank: item.priorityRank } : {}),
    pausedReason: item.pausedReason ?? null,
  };
}

export function toOverviewItem(
  item: SectionItem,
  projection: ItemProjection,
  context: ItemProjectionContext,
): StatusOverviewItem {
  const { source, index } = projection;
  const derived = deriveItemFacts(item, source, context);
  const { facts, stableId, nextStep, workflowStatus } = derived;
  return {
    key: `${source}:${stableId ?? item.id ?? String(index)}`,
    recordId: facts.recordId,
    source,
    stableId,
    editTarget: editTargetFor(item, derived, context.input),
    ...contentFields(item, nextStep),
    ...statusInputFields(item, derived, context.input),
    resolution: facts.resolution,
    outcomeHistory: item.outcomeHistory ?? [],
    // A derived Next projection shares its record's one discussion; showing an
    // empty list there would claim the discussion has no messages.
    comments: item.comments ?? [],
    ...permissionFields(facts, context),
    workflowStatus,
    needsConfirmation: needsItemConfirmation(source, item),
    continuity: continuityField(source, item, context),
    ...weekChangesField({ item, stableId, workflowStatus, source, context }),
    ...verdictFields(item, source, context),
  };
}

function weekChangesField({
  item,
  stableId,
  workflowStatus,
  source,
  context,
}: {
  readonly item: SectionItem;
  readonly stableId: string | null;
  readonly workflowStatus: StatusOverviewItem["workflowStatus"];
  readonly source: StatusOverviewItem["source"];
  readonly context: ItemProjectionContext;
}): Pick<StatusOverviewItem, "weekChanges"> {
  const changes = currentItemWeekChanges({
    item,
    stableId,
    workflowStatus,
    current: source === "current" && context.historicalResult !== true,
    currentSection: context.input.currentSection,
    previousSection: context.previous,
  });
  return changes.length > 0 ? { weekChanges: changes } : {};
}

/** A previous-plan row is a commitment kept or a record already resolved. */
export function isPreviousPlanItem(item: SectionItem): boolean {
  return hasNextCommitment(item) || item.resolution != null;
}
