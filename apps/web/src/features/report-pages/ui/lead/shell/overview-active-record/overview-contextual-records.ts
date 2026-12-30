import {
  type LeadStatusOverviewOutput,
  reportDate,
  type ReportSectionReadModel,
  SAFE_TEXT_MAX_LENGTH,
} from "@weeklyreport/shared";
import { z } from "zod";

import type { AppLocale } from "../../../../../../i18n/config";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { getRequiredProseError } from "../../../../../../shared/ui/forms/record-prose-validation";
import {
  buildActivityDecisionSave,
  buildDecisionSaveBase,
  buildProductDecisionSave,
  collectDecisionErrors,
} from "../../../../../period";
import {
  type DecisionEntry,
  type DecisionInput,
  type KanbanItem,
  mapLeadItems,
  type Parent,
  type Product,
  type RiskEntry,
  type RiskInput,
  type StatusOverviewCreateTarget,
  type StatusOverviewItem,
  type StatusOverviewModel,
} from "../../../../../report-sections";
import {
  buildActivityRiskEntry,
  buildProductRiskEntry,
  collectRiskErrors,
} from "../../../../../review";

type EligibleParent = Parent & { readonly product?: Product };
interface Context {
  readonly parent: Parent;
  readonly eligibleParents: readonly EligibleParent[];
  readonly eligibleStages: readonly string[];
  readonly identity: { readonly id: string; readonly stableId: string };
}
type Errors = Record<string, string>;
type Result<T> =
  { readonly ok: true; readonly record: T } | { readonly ok: false; readonly errors: Errors };

function isWeeklyProduct(product: Product | undefined) {
  return product?.unstaged === true && product.stages.length === 0;
}

function validateContext(
  args: Context,
  stages: readonly string[],
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): { errors: Errors; parent: EligibleParent | undefined; unstaged: boolean } {
  const parent = args.eligibleParents.find(
    (item) => item.kind === args.parent.kind && item.id === args.parent.id,
  );
  const errors: Errors = {};
  if (
    !parent?.name.trim() ||
    !parent.id.trim() ||
    (parent.kind === "product" && parent.product?.id !== parent.id)
  )
    errors.parent = t("validation.parentEligible");
  if (
    !z.uuid().safeParse(args.identity.id).success ||
    !z.uuid().safeParse(args.identity.stableId).success
  )
    errors.identity = t("validation.identity");
  const unstaged = args.parent.kind === "activity" || isWeeklyProduct(parent?.product);
  if (
    unstaged
      ? stages.length > 0
      : stages.length === 0 || stages.some((stage) => !args.eligibleStages.includes(stage))
  )
    errors.stageNames = t("validation.stageEligible");
  return { errors, parent, unstaged };
}

type RiskArgs = Context & { readonly input: RiskInput };
type DecisionArgs = Context & {
  readonly input: DecisionInput;
  readonly authorName: string;
};

function riskText(input: RiskInput) {
  return { ...input, impact: input.impact ?? "", mitigation: input.mitigation ?? "" };
}

function checkRisk(args: RiskArgs, input: ReturnType<typeof riskText>, locale: AppLocale) {
  const t = createTranslatorFor(locale, "leadErrors");
  const { errors, parent, unstaged } = validateContext(args, args.input.stageNames, t);
  Object.assign(
    errors,
    collectRiskErrors({
      ...input,
      detailsOptional: true,
      isActivityParent: unstaged,
      effectiveStageNames: args.input.stageNames,
      locale,
    }),
  );
  if (!(["at-risk", "blocked"] as readonly string[]).includes(args.input.severity))
    errors.severity = t("validation.severityRequired");
  return { errors, parent };
}

function buildRiskRecord(
  parent: EligibleParent,
  common: ReturnType<typeof riskText> & { existingId: string; stableId: string },
  locale: AppLocale,
): RiskEntry {
  return parent.kind === "activity"
    ? buildActivityRiskEntry({
        ...common,
        activityId: parent.id,
        activityName: parent.name,
        locale,
      })
    : buildProductRiskEntry({
        ...common,
        product: { id: parent.id, name: parent.name },
      });
}

export function prepareContextualRisk(args: RiskArgs, locale: AppLocale = "en"): Result<RiskEntry> {
  const input = riskText(args.input);
  const { errors, parent } = checkRisk(args, input, locale);
  if (Object.keys(errors).length > 0 || !parent) return { ok: false, errors };
  const common = {
    existingId: args.identity.id,
    stableId: args.identity.stableId,
    ...input,
  };
  return { ok: true, record: buildRiskRecord(parent, common, locale) };
}

function decisionText(input: DecisionInput) {
  return { ...input, impact: input.impact ?? "" };
}

function checkDecision(
  args: DecisionArgs,
  input: ReturnType<typeof decisionText>,
  locale: AppLocale,
) {
  const t = createTranslatorFor(locale, "leadErrors");
  const { errors, parent } = validateContext(args, args.input.stageNames, t);
  Object.assign(
    errors,
    collectDecisionErrors({
      ...input,
      impactOptional: true,
      availableStages: args.eligibleStages,
      effectiveStageNames: args.input.stageNames,
      locale,
    }),
  );
  const authorError = getRequiredProseError(args.authorName, t("validation.author"), {
    maximumLength: SAFE_TEXT_MAX_LENGTH,
    locale,
  });
  if (authorError) errors.authorName = authorError;
  if (args.input.deadline && !reportDate().safeParse(args.input.deadline).success)
    errors.deadline = t("validation.deadline");
  return { errors, parent };
}

function buildDecisionRecord(
  parent: EligibleParent,
  base: ReturnType<typeof buildDecisionSaveBase>,
  stageNames: DecisionInput["stageNames"],
): DecisionEntry {
  return parent.kind === "activity"
    ? buildActivityDecisionSave({
        base,
        decision: null,
        selectedActivity: parent,
        activityId: parent.id,
      })
    : buildProductDecisionSave({
        base,
        decision: null,
        selectedProduct: parent.product,
        parentId: parent.id,
        effectiveStageNames: stageNames,
      });
}

export function prepareContextualDecision(
  args: DecisionArgs,
  locale: AppLocale = "en",
): Result<DecisionEntry> {
  const input = decisionText(args.input);
  const { errors, parent } = checkDecision(args, input, locale);
  if (Object.keys(errors).length > 0 || !parent) return { ok: false, errors };
  const base = buildDecisionSaveBase({
    decision: null,
    ...args.identity,
    ...input,
    owner: args.authorName,
  });
  return { ok: true, record: buildDecisionRecord(parent, base, args.input.stageNames) };
}

function priorPlanUnit(model: StatusOverviewModel, key: StatusOverviewItem["key"]) {
  return model.units.find(
    (candidate) =>
      !candidate.historical &&
      candidate.columns.priorCommitments.items.some((candidateItem) => candidateItem.key === key),
  );
}

function mappedPredecessor(
  section: Parameters<typeof mapLeadItems>[0],
  identity: { readonly recordId: string; readonly stableId: string },
  locale: AppLocale,
): KanbanItem | undefined {
  const predecessor = section.items.find(
    (candidate) => candidate.id === identity.recordId && candidate.stableId === identity.stableId,
  );
  if (!predecessor) return undefined;
  return mapLeadItems(section, predecessor.type, locale).find(
    (candidate) => candidate.id === predecessor.id,
  );
}

function placedInUnit(base: KanbanItem, unit: StatusOverviewModel["units"][number]): KanbanItem {
  return unit.kind === "activity"
    ? {
        ...base,
        parent: { kind: "activity", id: unit.id },
        productId: null,
        productName: unit.name,
        activityId: unit.id,
        activityName: unit.name,
        stageNames: [],
      }
    : {
        ...base,
        parent: { kind: "product", id: unit.id },
        productId: unit.id,
        productName: unit.name,
        activityId: null,
        activityName: undefined,
      };
}

interface PriorPlanInput {
  readonly output: LeadStatusOverviewOutput | undefined;
  readonly currentSection: ReportSectionReadModel;
  readonly model: StatusOverviewModel;
  readonly item: StatusOverviewItem;
  readonly locale?: AppLocale | undefined;
}

export function buildPriorPlanSeed({
  output,
  currentSection,
  model,
  item,
  locale = "en",
}: PriorPlanInput): { target: StatusOverviewCreateTarget; seed: KanbanItem } | null {
  if (
    output?.predecessor.availability !== "available" ||
    item.source !== "previous" ||
    !item.recordId ||
    !item.stableId
  )
    return null;
  const identity = { recordId: item.recordId, stableId: item.stableId };
  if (currentSection.items.some((candidate) => candidate.stableId === identity.stableId))
    return null;
  const unit = priorPlanUnit(model, item.key);
  const mapped = mappedPredecessor(output.predecessor.section, identity, locale);
  if (!unit || !mapped) return null;
  const target: StatusOverviewCreateTarget = {
    source: "current",
    unitKind: unit.kind,
    unitId: unit.id,
  };
  const carried = { ...mapped, stableId: identity.stableId, text: item.text, nextStepText: null };
  return { target, seed: placedInUnit(carried, unit) };
}
