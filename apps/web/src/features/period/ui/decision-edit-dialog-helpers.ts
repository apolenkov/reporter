import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { getRequiredProseError } from "../../../shared/ui/forms/record-prose-validation";
import type { DecisionEntry, ParentActivityOption, Product } from "../../report-sections";
import { canonicalStageNames } from "../../report-sections";

export interface DecisionFieldErrors {
  text?: string;
  impact?: string;
  stageNames?: string;
}

function decisionImpactError(args: {
  readonly impact: string;
  readonly publishedLocked: boolean | undefined;
  readonly impactOptional: boolean | undefined;
  readonly locale: AppLocale;
  readonly t: ReturnType<typeof createTranslatorFor<"leadPeriod">>;
}): DecisionFieldErrors {
  if (args.impact.trim().length === 0) {
    if (args.publishedLocked === true) {
      return {
        impact: args.t("decision.errorPublishedImpact"),
      };
    }
    if (args.impactOptional === true) return {};
  }
  const impactField = { label: args.t("decision.fieldImpact"), locale: args.locale };
  return decisionProseError("impact", args.impact, impactField);
}

export function collectDecisionErrors(args: {
  readonly text: string;
  readonly impact: string;
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  // An author's unfinished decision may be saved before its impact is written.
  readonly impactOptional?: boolean;
  readonly publishedLocked?: boolean | undefined;
  readonly locale?: AppLocale | undefined;
}): DecisionFieldErrors {
  const locale = args.locale ?? "en";
  const t = createTranslatorFor(locale, "leadPeriod");
  const stageRequired = args.availableStages.length > 0 && args.effectiveStageNames.length === 0;
  return {
    ...decisionProseError("text", args.text, { label: t("decision.fieldText"), locale }),
    ...decisionImpactError({
      impact: args.impact,
      publishedLocked: args.publishedLocked,
      impactOptional: args.impactOptional,
      locale,
      t,
    }),
    ...(stageRequired ? { stageNames: t("decision.errorStageRequired") } : {}),
  };
}

function decisionProseError(
  field: "text" | "impact",
  value: string,
  { label, locale }: { readonly label: string; readonly locale: AppLocale },
): DecisionFieldErrors {
  const error = getRequiredProseError(value, label, {
    maximumLength: SAFE_TEXT_MAX_LENGTH,
    locale,
  });
  return error ? { [field]: error } : {};
}

export interface DecisionFormSeed {
  readonly text: string;
  readonly owner: string;
  readonly impact: string;
  readonly deadline: string;
  readonly stageNames: string[];
}

export function resolveDecisionFormSeed(
  decision: DecisionEntry | null,
  defaultOwner: string | undefined,
): DecisionFormSeed {
  if (!decision) {
    return {
      text: "",
      owner: defaultOwner ?? "",
      impact: "",
      deadline: "",
      stageNames: [],
    };
  }

  return {
    text: decision.text,
    // Owner is not user-editable: a decision is always owned by its author —
    // the current lead on create, the saved owner on edit.
    owner: decision.owner,
    impact: decision.impact,
    deadline: decision.deadline ?? "",
    stageNames: [...decision.stageNames],
  };
}

export function resolveDecisionProductName(
  selectedProduct: Product | undefined,
  decision: DecisionEntry | null,
): string {
  return selectedProduct?.name ?? decision?.productName ?? "";
}

interface DecisionSaveBase {
  readonly id: string;
  readonly stableId?: string | undefined;
  readonly text: string;
  readonly owner: string;
  readonly impact: string;
  readonly deadline: string | null;
}

export function buildDecisionSaveBase(args: {
  readonly decision: DecisionEntry | null;
  readonly id?: string | undefined;
  readonly stableId?: string | undefined;
  readonly text: string;
  readonly owner: string;
  readonly impact: string;
  readonly deadline: string;
}): DecisionSaveBase {
  return {
    id: args.decision?.id ?? args.id ?? crypto.randomUUID(),
    ...((args.decision?.stableId ?? args.stableId) === undefined
      ? {}
      : { stableId: args.decision?.stableId ?? args.stableId }),
    text: args.text,
    owner: args.owner,
    impact: args.impact,
    deadline: args.deadline ? args.deadline : null,
  };
}

export function buildActivityDecisionSave(args: {
  readonly base: DecisionSaveBase;
  readonly decision: DecisionEntry | null;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly activityId: string;
}): DecisionEntry {
  const name = args.selectedActivity?.name ?? args.decision?.activityName ?? "";
  return {
    ...args.base,
    productId: "",
    productName: name,
    activityId: args.activityId,
    activityName: name,
    stageNames: [],
  };
}

// An absent product name stays empty — never a fabricated catch-all label.
export function buildProductDecisionSave(args: {
  readonly base: DecisionSaveBase;
  readonly decision: DecisionEntry | null;
  readonly selectedProduct: Product | undefined;
  readonly parentId: string;
  readonly effectiveStageNames: readonly string[];
}): DecisionEntry {
  return {
    ...args.base,
    productId: args.parentId || "",
    productName: args.selectedProduct?.name ?? args.decision?.productName ?? "",
    activityId: null,
    stageNames: canonicalStageNames(args.effectiveStageNames),
  };
}
