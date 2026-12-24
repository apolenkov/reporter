import type { RefObject } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { Product, RiskEntry } from "../../../report-sections";
import { resolveSaveProduct } from "../../../report-sections";
import {
  buildActivityRiskEntry,
  buildProductRiskEntry,
  collectRiskErrors,
  type RiskFieldErrors,
} from "../review-acknowledge-bar/risk-edit-dialog-helpers";
import type { RiskEditFields } from "../section-verdict-control/use-risk-edit-fields";
import type { RiskEditParentStage } from "../section-verdict-control/use-risk-edit-parent-stage";

export type { RiskEditFields, RiskEditParentStage };

export interface RiskSaveArgs {
  readonly fields: RiskEditFields;
  readonly parentStage: RiskEditParentStage;
  readonly products: readonly Product[];
  readonly risk: RiskEntry | null;
  readonly onSave: (next: RiskEntry & { impact: string; mitigation: string }) => void;
  readonly dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  // Field ids are dialog-scoped, so the picker id is derived, not literal.
  readonly idPrefix: string;
  readonly detailsOptional: boolean;
  readonly locale?: AppLocale | undefined;
}

interface TrimmedProse {
  readonly text: string;
  readonly impact: string;
  readonly mitigation: string;
}

// Surface every error, then focus the first invalid control. Stage checkboxes
// have no local ref, so they are found by their group inside the dialog.
function reportRiskErrors(args: RiskSaveArgs, errors: RiskFieldErrors): void {
  args.fields.setFieldErrors({
    text: errors.text,
    impact: errors.impact,
    mitigation: errors.mitigation,
  });
  args.parentStage.setParentError(errors.parent);
  args.parentStage.setStageError(errors.stageNames);
  if (args.fields.focusFirstInvalid(errors)) return;
  if (errors.parent) {
    // The picker id is dialog-scoped, so ids stay unique document-wide.
    document.getElementById(`${args.idPrefix}-risk-product`)?.focus();
    return;
  }
  if (errors.stageNames) {
    args.dialogSurfaceRef.current
      ?.querySelector<HTMLInputElement>('[data-testid="stage-checkbox-group"] input')
      ?.focus();
  }
}

function emitActivityRisk(args: RiskSaveArgs, prose: TrimmedProse, parentId: string): void {
  const { parentStage, risk } = args;
  args.onSave(
    buildActivityRiskEntry({
      existingId: risk?.id,
      activityId: parentId,
      activityName: parentStage.selectedActivity?.name,
      severity: parentStage.severity,
      locale: args.locale,
      ...prose,
    }),
  );
}

// An activity parent yields an activity-parented risk (empty productId, no
// stage); a product parent keeps the product + stage shape.
function emitRiskSave(args: RiskSaveArgs, prose: TrimmedProse): void {
  const { parentStage, risk } = args;
  const parentId = parentStage.parent.kind === "unresolved" ? undefined : parentStage.parent.id;
  if (parentStage.isActivityParent) {
    emitActivityRisk(args, prose, parentId ?? "");
    return;
  }
  const product = resolveSaveProduct(args.products, risk, parentId ?? "");
  if (!product) {
    reportRiskErrors(args, {
      parent: createTranslatorFor(args.locale ?? "en", "leadErrors")("risk.noProduct"),
    });
    return;
  }
  args.onSave(
    buildProductRiskEntry({
      existingId: risk?.id,
      product,
      stageNames: parentStage.effectiveStageNames,
      severity: parentStage.severity,
      ...prose,
    }),
  );
}

// Validate the trimmed fields and emit, or route the errors back to the form.
// The dead-end early return keeps onSave from firing with an empty stageNames
// array, whose "Select at least one stage." error would be unsatisfiable.
export function saveRisk(args: RiskSaveArgs): void {
  const { fields, parentStage } = args;
  if (parentStage.isDeadEnd) return;
  const parentMissing = parentStage.parent.kind === "unresolved";
  const errors = collectRiskErrors({
    text: fields.text,
    impact: fields.impact,
    mitigation: fields.mitigation,
    isActivityParent: parentStage.isActivityParent,
    effectiveStageNames: parentStage.effectiveStageNames,
    detailsOptional: args.detailsOptional,
    locale: args.locale,
  });
  if (parentMissing) {
    errors.parent = createTranslatorFor(args.locale ?? "en", "leadErrors")("risk.noProduct");
    delete errors.stageNames;
  }
  if (Object.keys(errors).length > 0) {
    reportRiskErrors(args, errors);
    return;
  }
  const prose: TrimmedProse = {
    text: fields.text.trim(),
    impact: fields.impact.trim(),
    mitigation: fields.mitigation.trim(),
  };
  emitRiskSave(args, prose);
}
