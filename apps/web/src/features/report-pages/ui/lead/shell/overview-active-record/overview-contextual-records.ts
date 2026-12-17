import { reportDate, SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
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
import type {
  DecisionEntry,
  DecisionInput,
  Parent,
  Product,
  RiskEntry,
  RiskInput,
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

function validateContext(
  args: Context,
  stages: readonly string[],
  t: ReturnType<typeof createTranslatorFor<"leadErrors">>,
): { errors: Errors; parent: EligibleParent | undefined } {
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
  if (
    args.parent.kind === "activity"
      ? stages.length > 0
      : stages.length === 0 || stages.some((stage) => !args.eligibleStages.includes(stage))
  )
    errors.stageNames = t("validation.stageEligible");
  return { errors, parent };
}

export function prepareContextualRisk(
  args: Context & { readonly input: RiskInput },
  locale: AppLocale = "en",
): Result<RiskEntry> {
  const t = createTranslatorFor(locale, "leadErrors");
  const input = {
    ...args.input,
    impact: args.input.impact ?? "",
    mitigation: args.input.mitigation ?? "",
  };
  const { errors, parent } = validateContext(args, args.input.stageNames, t);
  Object.assign(
    errors,
    collectRiskErrors({
      ...input,
      detailsOptional: true,
      isActivityParent: args.parent.kind === "activity",
      effectiveStageNames: args.input.stageNames,
      locale,
    }),
  );
  if (!(["at-risk", "blocked"] as readonly string[]).includes(args.input.severity))
    errors.severity = t("validation.severityRequired");
  if (Object.keys(errors).length > 0 || !parent) return { ok: false, errors };
  const common = {
    existingId: args.identity.id,
    stableId: args.identity.stableId,
    ...input,
  };
  const record =
    parent.kind === "activity"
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
  return { ok: true, record };
}

export function prepareContextualDecision(
  args: Context & {
    readonly input: DecisionInput;
    readonly authorName: string;
  },
  locale: AppLocale = "en",
): Result<DecisionEntry> {
  const t = createTranslatorFor(locale, "leadErrors");
  const input = { ...args.input, impact: args.input.impact ?? "" };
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
  const authorError = getRequiredProseError(
    args.authorName,
    t("validation.author"),
    SAFE_TEXT_MAX_LENGTH,
    locale,
  );
  if (authorError) errors.authorName = authorError;
  if (args.input.deadline && !reportDate().safeParse(args.input.deadline).success)
    errors.deadline = t("validation.deadline");
  if (Object.keys(errors).length > 0 || !parent) return { ok: false, errors };
  const base = buildDecisionSaveBase({
    decision: null,
    ...args.identity,
    ...input,
    owner: args.authorName,
  });
  const record =
    parent.kind === "activity"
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
          effectiveStageNames: args.input.stageNames,
        });
  return { ok: true, record };
}
