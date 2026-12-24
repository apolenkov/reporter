import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { getRequiredProseError } from "../../../../shared/ui/forms/record-prose-validation";
import type { ParentActivityOption, Product, RiskEntry } from "../../../report-sections";
import { canonicalStageNames } from "../../../report-sections";

export type RiskSeverity = "at-risk" | "blocked";

export interface RiskFieldErrors {
  parent?: string;
  text?: string;
  impact?: string;
  mitigation?: string;
  stageNames?: string;
}

// Called once in useState initializer; never re-run on stage toggles so the
// user's explicit severity choice stays sticky.
export function deriveFromPreChecked(
  product: Product | undefined,
  ownedStages: readonly string[],
): RiskSeverity {
  const flagged = (product?.stages ?? []).filter((s) => ownedStages.includes(s.stageName));
  if (flagged.some((s) => s.status === "blocked")) return "blocked";
  return "at-risk";
}

// Pre-flagged owned stages for a product parent (info strip only). Empty for
// an activity parent, so the strip self-suppresses there.
export function computePreCheckedStages(
  seedProduct: Product | undefined,
  ownedStages: readonly string[],
): { name: string; severity: RiskSeverity }[] {
  return (seedProduct?.stages ?? [])
    .filter(
      (s): s is Product["stages"][number] & { status: RiskSeverity } =>
        s.status === "at-risk" || s.status === "blocked",
    )
    .filter((stage) => ownedStages.includes(stage.stageName))
    .map((s) => ({
      name: s.stageName,
      severity: s.status,
    }));
}

interface RiskProseInput {
  readonly text: string;
  readonly impact: string;
  readonly mitigation: string;
  readonly isActivityParent: boolean;
  readonly effectiveStageNames: readonly string[];
  // An author may save a named risk and add its details later; a blank detail
  // is then no error, while a written one is still checked.
  readonly detailsOptional?: boolean | undefined;
  readonly locale?: AppLocale | undefined;
}

// Only the failing fields get a key, so `Object.keys(...).length === 0`
// still reads as "valid".
// Stage required only for a product parent; activities own no stage.
export function collectRiskErrors(args: RiskProseInput): RiskFieldErrors {
  const optional = args.detailsOptional === true;
  const locale = args.locale ?? "en";
  const t = createTranslatorFor(locale, "leadErrors");
  return {
    ...proseError({
      label: t("validation.riskDescription"),
      value: args.text,
      field: "text",
      locale,
    }),
    ...detailError({
      label: t("validation.impact"),
      value: args.impact,
      field: "impact",
      optional,
      locale,
    }),
    ...detailError({
      label: t("validation.mitigation"),
      value: args.mitigation,
      field: "mitigation",
      optional,
      locale,
    }),
    ...(!args.isActivityParent && args.effectiveStageNames.length === 0
      ? { stageNames: t("validation.stageRequired") }
      : {}),
  };
}

function proseError({
  label,
  value,
  field,
  locale,
}: {
  readonly label: string;
  readonly value: string;
  readonly field: "text" | "impact" | "mitigation";
  readonly locale: AppLocale;
}): RiskFieldErrors {
  const error = getRequiredProseError(value, label, {
    maximumLength: SAFE_TEXT_MAX_LENGTH,
    locale,
  });
  return error ? { [field]: error } : {};
}

function detailError({
  label,
  value,
  field,
  optional,
  locale,
}: {
  readonly label: string;
  readonly value: string;
  readonly field: "impact" | "mitigation";
  readonly optional: boolean;
  readonly locale: AppLocale;
}): RiskFieldErrors {
  if (optional && value.trim().length === 0) return {};
  return proseError({ label, value, field, locale });
}

export function resolveRiskParentName(args: {
  readonly isActivityParent: boolean;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly products: readonly Product[];
  readonly parentId: string;
  readonly risk: RiskEntry | null;
}): string {
  if (args.isActivityParent) return args.selectedActivity?.name ?? "";
  const product = args.products.find((p) => p.id === args.parentId);
  if (product) return product.name;
  return args.risk?.productId === args.parentId ? args.risk.productName : "";
}

type RiskSaveEntry = RiskEntry & { impact: string; mitigation: string };

type RiskDialogState =
  | { open: false }
  | {
      open: true;
      mode: "create";
      seedProductId?: string | undefined;
      seedActivityId?: string | undefined;
    }
  | { open: true; mode: "edit"; entity: RiskSaveEntry };

interface RiskDialogCreatePrefill {
  readonly stageNames?: readonly string[] | undefined;
  readonly severity?: RiskSeverity | undefined;
}

// Activity-parented: empty productId, no stage (activities own no SDLC stage).
export function buildActivityRiskEntry(args: {
  readonly existingId: string | undefined;
  readonly stableId?: string | undefined;
  readonly activityId: string;
  readonly activityName: string | undefined;
  readonly severity: RiskSeverity;
  readonly text: string;
  readonly impact: string;
  readonly mitigation: string;
  readonly locale?: AppLocale | undefined;
}): RiskSaveEntry {
  return {
    id: args.existingId ?? crypto.randomUUID(),
    ...(args.stableId === undefined ? {} : { stableId: args.stableId }),
    productId: "",
    productName:
      args.activityName ?? createTranslatorFor(args.locale ?? "en", "leadErrors")("risk.unknown"),
    activityId: args.activityId,
    activityName: args.activityName,
    stageNames: [],
    severity: args.severity,
    text: args.text,
    impact: args.impact,
    mitigation: args.mitigation,
  };
}

export function buildProductRiskEntry(args: {
  readonly existingId: string | undefined;
  readonly stableId?: string | undefined;
  readonly product: { id: string; name: string };
  readonly stageNames: readonly string[];
  readonly severity: RiskSeverity;
  readonly text: string;
  readonly impact: string;
  readonly mitigation: string;
}): RiskSaveEntry {
  return {
    id: args.existingId ?? crypto.randomUUID(),
    ...(args.stableId === undefined ? {} : { stableId: args.stableId }),
    productId: args.product.id,
    productName: args.product.name,
    activityId: null,
    stageNames: canonicalStageNames(args.stageNames),
    severity: args.severity,
    text: args.text,
    impact: args.impact,
    mitigation: args.mitigation,
  };
}

type RiskDialogSeedProps =
  | {
      risk: RiskSaveEntry;
      defaultProductId: undefined;
      defaultActivityId: undefined;
      initialStageNames: undefined;
      initialSeverity: undefined;
    }
  | {
      risk: null;
      defaultProductId: string | undefined;
      defaultActivityId: string | undefined;
      initialStageNames: readonly string[] | undefined;
      initialSeverity: RiskSeverity | undefined;
    };

// Closed and edit dialogs carry no create seed.
function unseededProps<T extends RiskSaveEntry | null>(risk: T) {
  return {
    risk,
    defaultProductId: undefined,
    defaultActivityId: undefined,
    initialStageNames: undefined,
    initialSeverity: undefined,
  };
}

// Map dialog-lifecycle + chip-raise prefill onto RiskEditDialog seed props
// so the section wires the dialog with one spread instead of mode ternaries.
export function deriveRiskDialogSeedProps(
  dialogState: RiskDialogState,
  createPrefill: RiskDialogCreatePrefill | null,
): RiskDialogSeedProps {
  if (!dialogState.open) return unseededProps(null);
  if (dialogState.mode === "edit") return unseededProps(dialogState.entity);
  return {
    risk: null,
    defaultProductId: dialogState.seedProductId,
    defaultActivityId: dialogState.seedActivityId,
    initialStageNames: createPrefill?.stageNames,
    initialSeverity: createPrefill?.severity,
  };
}
