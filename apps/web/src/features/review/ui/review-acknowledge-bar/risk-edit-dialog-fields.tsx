"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { type JSX, type RefObject, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ChoiceChipRow } from "../../../../shared/ui/forms/choice-chip-row";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";
import type { ParentActivityOption, Product, RecordParent } from "../../../report-sections";
import { ParentPicker, StageStep } from "../../../report-sections";
import { SEVERITY_CHOICES } from "../risk-edit-dialog/risk-severity-choices";
import type { RiskSeverity } from "./risk-edit-dialog-helpers";

interface RiskEditDialogFieldsProps {
  // Dialog-scoped id prefix so two co-mounted editors never share labels,
  // textarea names or the derived -error/-limit/-hint description ids.
  readonly idPrefix: string;
  readonly text: string;
  readonly onTextChange: (value: string) => void;
  readonly textError: string | undefined;
  readonly textRef: RefObject<HTMLTextAreaElement | null>;
  readonly impact: string;
  readonly onImpactChange: (value: string) => void;
  readonly impactError: string | undefined;
  readonly impactRef: RefObject<HTMLTextAreaElement | null>;
  readonly mitigation: string;
  readonly onMitigationChange: (value: string) => void;
  readonly mitigationError: string | undefined;
  readonly mitigationRef: RefObject<HTMLTextAreaElement | null>;
  readonly detailsOptional: boolean;
  readonly parent: RecordParent;
  readonly parentError: string | undefined;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly onParentChange: (next: RecordParent) => void;
  readonly isActivityParent: boolean;
  readonly stageNames: string[];
  readonly availableStages: readonly string[];
  readonly severity: RiskSeverity;
  readonly isZeroOwnedStageDeadEnd: boolean;
  readonly stageError: string | undefined;
  readonly onStageChange: (next: string[]) => void;
  readonly onSeveritySelect: (value: RiskSeverity) => void;
}

// Textarea heights: the risk statement gets one extra line over its two
// follow-ups, which are typically one sentence each.
const RISK_TEXT_MIN_HEIGHT_PX = 60;
const RISK_FOLLOW_UP_MIN_HEIGHT_PX = 50;

type RiskProseColumnProps = Pick<
  RiskEditDialogFieldsProps,
  | "idPrefix"
  | "text"
  | "onTextChange"
  | "textError"
  | "textRef"
  | "impact"
  | "onImpactChange"
  | "impactError"
  | "impactRef"
  | "mitigation"
  | "onMitigationChange"
  | "mitigationError"
  | "mitigationRef"
  | "detailsOptional"
>;

function RiskStatementField({
  idPrefix,
  text,
  onTextChange,
  textError,
  textRef,
}: RiskProseColumnProps) {
  const t = useTranslations("leadRecords");
  return (
    <RecordTextareaField
      id={`${idPrefix}-risk-text`}
      label={t("review.riskDialog.labelRisk")}
      required
      value={text}
      onChange={onTextChange}
      error={textError}
      placeholder={t("review.riskDialog.placeholderRisk")}
      minHeightPx={RISK_TEXT_MIN_HEIGHT_PX}
      focusOnMount
      textareaRef={textRef}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
    />
  );
}

function RiskImpactField({
  idPrefix,
  impact,
  onImpactChange,
  impactError,
  impactRef,
  detailsOptional,
}: RiskProseColumnProps) {
  const t = useTranslations("leadRecords");
  const detailsLaterHint = (
    <p className="mb-1 text-compact text-[var(--color-muted-foreground)]">
      {t("review.riskDialog.detailsLaterHint")}
    </p>
  );
  return (
    <RecordTextareaField
      id={`${idPrefix}-risk-impact`}
      label={t("review.riskDialog.labelImpact")}
      required={!detailsOptional}
      hint={detailsOptional ? detailsLaterHint : undefined}
      value={impact}
      onChange={onImpactChange}
      error={impactError}
      placeholder={t("review.riskDialog.placeholderImpact")}
      minHeightPx={RISK_FOLLOW_UP_MIN_HEIGHT_PX}
      textareaRef={impactRef}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
    />
  );
}

function RiskMitigationField({
  idPrefix,
  mitigation,
  onMitigationChange,
  mitigationError,
  mitigationRef,
  detailsOptional,
}: RiskProseColumnProps) {
  const t = useTranslations("leadRecords");
  return (
    <RecordTextareaField
      id={`${idPrefix}-risk-mitigation`}
      label={t("review.riskDialog.labelMitigation")}
      required={!detailsOptional}
      value={mitigation}
      onChange={onMitigationChange}
      error={mitigationError}
      placeholder={t("review.riskDialog.placeholderMitigation")}
      minHeightPx={RISK_FOLLOW_UP_MIN_HEIGHT_PX}
      textareaRef={mitigationRef}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
    />
  );
}

// Risk → Impact → Mitigation, the order a reader needs them.
function RiskProseColumn(props: RiskProseColumnProps) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <RiskStatementField {...props} />
      <RiskImpactField {...props} />
      <RiskMitigationField {...props} />
    </div>
  );
}

type RiskClassificationPanelProps = Pick<
  RiskEditDialogFieldsProps,
  | "idPrefix"
  | "parent"
  | "parentError"
  | "products"
  | "activities"
  | "onParentChange"
  | "isActivityParent"
  | "stageNames"
  | "availableStages"
  | "severity"
  | "isZeroOwnedStageDeadEnd"
  | "stageError"
  | "onStageChange"
  | "onSeveritySelect"
>;

function RiskStageStep({
  idPrefix,
  stageNames,
  availableStages,
  severity,
  isZeroOwnedStageDeadEnd,
  stageError,
  onStageChange,
}: RiskClassificationPanelProps) {
  const t = useTranslations("leadRecords");
  return (
    <StageStep
      id={`${idPrefix}-risk-stage`}
      stageNames={stageNames}
      availableStages={availableStages}
      previewSeverity={severity}
      isDeadEnd={isZeroOwnedStageDeadEnd}
      error={stageError}
      deadEndNotice={t("review.riskDialog.deadEndNotice")}
      onChange={(next) => {
        onStageChange([...next]);
      }}
    />
  );
}

function RiskClassificationPanel(props: RiskClassificationPanelProps) {
  const t = useTranslations("leadRecords");
  return (
    <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <span className="block text-xs font-semibold tracking-wide text-[var(--color-muted-foreground)] uppercase">
        {t("review.riskDialog.classification")}
      </span>

      {/* Parent first (same order as the item dialog); activity hides stages. */}
      <ParentPicker
        id={`${props.idPrefix}-risk-product`}
        value={props.parent}
        error={props.parentError}
        products={props.products}
        activities={props.activities}
        onChange={props.onParentChange}
      />

      {!props.isActivityParent && <RiskStageStep {...props} />}

      <SeverityChoice severity={props.severity} onSeveritySelect={props.onSeveritySelect} />
    </div>
  );
}

function SeverityLegend({
  labelId,
  hintId,
}: {
  readonly labelId: string;
  readonly hintId: string;
}) {
  const t = useTranslations("leadRecords");
  return (
    <>
      <span
        id={labelId}
        className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)]"
      >
        {t("review.riskDialog.severity")}
      </span>
      <p id={hintId} className="mb-1 text-compact text-[var(--color-muted-foreground)]">
        <strong>{t("review.riskCard.atRisk")}</strong>
        {t("review.riskDialog.severityHintAtRisk")}
        <strong>{t("review.riskCard.blocked")}</strong>
        {t("review.riskDialog.severityHintBlocked")}
      </p>
    </>
  );
}

function SeverityChoice({
  severity,
  onSeveritySelect,
}: Pick<RiskEditDialogFieldsProps, "severity" | "onSeveritySelect">) {
  const t = useTranslations("leadRecords");
  const labelId = useId();
  const hintId = useId();
  const choices = SEVERITY_CHOICES.map((choice) => ({
    ...choice,
    label: choice.value === "blocked" ? t("review.riskCard.blocked") : t("review.riskCard.atRisk"),
  }));

  return (
    <div>
      <SeverityLegend labelId={labelId} hintId={hintId} />
      <ChoiceChipRow
        choices={choices}
        value={severity}
        onSelect={onSeveritySelect}
        ariaLabelledBy={labelId}
        ariaDescribedBy={hintId}
      />
    </div>
  );
}

export function RiskEditDialogFields(props: RiskEditDialogFieldsProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch">
      <RiskProseColumn {...props} />
      <RiskClassificationPanel {...props} />
    </div>
  );
}
