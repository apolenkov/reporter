"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import type { RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../shared/lib/auth/session-provider";
import { toZonedDayString } from "../../../shared/lib/format/format-date";
import { RecordTextareaField } from "../../../shared/ui/forms/record-textarea-field";
import type { ParentActivityOption, Product, RecordParent } from "../../report-sections";
import { ParentPicker, StageStep } from "../../report-sections";

interface DecisionEditDialogFieldsProps {
  readonly text: string;
  readonly onTextChange: (value: string) => void;
  readonly textError: string | undefined;
  readonly textRef: RefObject<HTMLTextAreaElement | null>;
  readonly deadline: string;
  readonly onDeadlineChange: (value: string) => void;
  readonly impact: string;
  readonly onImpactChange: (value: string) => void;
  readonly impactError: string | undefined;
  readonly impactRef: RefObject<HTMLTextAreaElement | null>;
  readonly impactOptional: boolean;
  readonly parent: RecordParent;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly onParentChange: (next: RecordParent) => void;
  readonly isActivityParent: boolean;
  readonly stageNames: string[];
  readonly availableStages: readonly string[];
  readonly isDeadEnd: boolean;
  readonly stageError: string | undefined;
  readonly headerProductName: string;
  readonly onStageChange: (next: string[]) => void;
}

type DecisionProseColumnProps = Pick<
  DecisionEditDialogFieldsProps,
  | "text"
  | "onTextChange"
  | "textError"
  | "textRef"
  | "deadline"
  | "onDeadlineChange"
  | "impact"
  | "onImpactChange"
  | "impactError"
  | "impactRef"
  | "impactOptional"
>;

type DecisionClassificationColumnProps = Pick<
  DecisionEditDialogFieldsProps,
  | "parent"
  | "products"
  | "activities"
  | "onParentChange"
  | "isActivityParent"
  | "stageNames"
  | "availableStages"
  | "isDeadEnd"
  | "stageError"
  | "headerProductName"
  | "onStageChange"
>;

function DecisionTextField({
  text,
  onTextChange,
  textError,
  textRef,
}: Pick<DecisionProseColumnProps, "text" | "onTextChange" | "textError" | "textRef">) {
  const t = useTranslations("leadPeriod");
  return (
    <RecordTextareaField
      id="dec-text"
      label={t("decision.labelDecision")}
      required
      value={text}
      onChange={onTextChange}
      error={textError}
      placeholder={t("decision.placeholder")}
      minHeightPx={60}
      focusOnMount
      textareaRef={textRef}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
      fill={false}
      hint={
        <p className="mb-1 text-compact text-[var(--color-muted-foreground)]">
          {t("decision.hint")}
        </p>
      }
    />
  );
}

function PastDeadlineWarning() {
  const t = useTranslations("leadPeriod");
  return (
    <p
      id="dec-deadline-warning"
      role="status"
      className="mt-1 text-compact text-[var(--color-muted-foreground)]"
    >
      {t("decision.deadlinePast")}
    </p>
  );
}

function DecisionDeadlineField({
  deadline,
  onDeadlineChange,
}: Pick<DecisionProseColumnProps, "deadline" | "onDeadlineChange">) {
  const t = useTranslations("leadPeriod");
  const timeZone = useOrganizationTimeZone();
  // ISO dates compare lexicographically; today is the organization's calendar day.
  const isPast = deadline !== "" && deadline < toZonedDayString(new Date(), timeZone);
  return (
    <div>
      <Field id="dec-deadline" label={t("decision.deadline")}>
        <Input
          name="deadline"
          autoComplete="off"
          type="date"
          value={deadline}
          aria-describedby={isPast ? "dec-deadline-warning" : undefined}
          onChange={(e) => {
            onDeadlineChange(e.target.value);
          }}
        />
      </Field>
      {isPast ? <PastDeadlineWarning /> : null}
    </div>
  );
}

type DecisionImpactFieldProps = Pick<
  DecisionProseColumnProps,
  "impact" | "onImpactChange" | "impactError" | "impactRef" | "impactOptional"
>;

function DecisionImpactField({
  impact,
  onImpactChange,
  impactError,
  impactRef,
  impactOptional,
}: DecisionImpactFieldProps) {
  const t = useTranslations("leadPeriod");
  const impactLaterHint = (
    <p className="mb-1 text-compact text-[var(--color-muted-foreground)]">
      {t("decision.impactLater")}
    </p>
  );
  return (
    <RecordTextareaField
      id="dec-impact"
      label={t("decision.labelImpact")}
      required={!impactOptional}
      hint={impactOptional ? impactLaterHint : undefined}
      value={impact}
      onChange={onImpactChange}
      error={impactError}
      placeholder={t("decision.impactPlaceholder")}
      minHeightPx={50}
      textareaRef={impactRef}
      characterLimit={SAFE_TEXT_MAX_LENGTH}
    />
  );
}

function DecisionProseColumn(props: DecisionProseColumnProps) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <DecisionTextField
        text={props.text}
        onTextChange={props.onTextChange}
        textError={props.textError}
        textRef={props.textRef}
      />

      <DecisionDeadlineField deadline={props.deadline} onDeadlineChange={props.onDeadlineChange} />

      <DecisionImpactField
        impact={props.impact}
        onImpactChange={props.onImpactChange}
        impactError={props.impactError}
        impactRef={props.impactRef}
        impactOptional={props.impactOptional}
      />
    </div>
  );
}

type DecisionStageStepProps = Pick<
  DecisionClassificationColumnProps,
  | "stageNames"
  | "availableStages"
  | "isDeadEnd"
  | "stageError"
  | "headerProductName"
  | "onStageChange"
>;

function DecisionStageStep({
  stageNames,
  availableStages,
  isDeadEnd,
  stageError,
  headerProductName,
  onStageChange,
}: DecisionStageStepProps) {
  const t = useTranslations("leadPeriod");
  return (
    <StageStep
      id="dec-stage"
      stageNames={stageNames}
      availableStages={availableStages}
      isDeadEnd={isDeadEnd}
      error={stageError}
      deadEndNotice={
        headerProductName
          ? t("decision.deadEndWith", { name: headerProductName })
          : t("decision.deadEnd")
      }
      onChange={(next) => {
        onStageChange([...next]);
      }}
    />
  );
}

function DecisionClassificationColumn(props: DecisionClassificationColumnProps) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="space-y-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-background)] p-4">
      <span className="block text-xs font-semibold tracking-wide text-[var(--color-muted-foreground)] uppercase">
        {t("decision.classification")}
      </span>

      <ParentPicker
        id="dec-product"
        value={props.parent}
        products={props.products}
        activities={props.activities}
        onChange={props.onParentChange}
      />

      {/* Stage step is product-only — activities own no SDLC stage. */}
      {!props.isActivityParent && (
        <DecisionStageStep
          stageNames={props.stageNames}
          availableStages={props.availableStages}
          isDeadEnd={props.isDeadEnd}
          stageError={props.stageError}
          headerProductName={props.headerProductName}
          onStageChange={props.onStageChange}
        />
      )}
    </div>
  );
}

export function DecisionEditDialogFields(props: DecisionEditDialogFieldsProps): JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:items-stretch">
      <DecisionProseColumn {...props} />
      <DecisionClassificationColumn {...props} />
    </div>
  );
}
