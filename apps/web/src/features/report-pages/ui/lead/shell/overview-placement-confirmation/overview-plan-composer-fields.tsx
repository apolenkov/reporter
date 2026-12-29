"use client";

import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, type RefObject, useEffect, useId, useRef, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import {
  computeEffectiveStageNames,
  ownedStagesForProject,
  ParentPicker,
  StageStep,
} from "../../../../../report-sections";
import {
  nextPlanHint,
  type OverviewPlanFields,
  type OverviewPlanState,
  type PlanOutcome,
  planProject,
} from "./overview-plan-command";

const MAX_OUTCOME_TEXT = 500;
export const BUTTON = "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm";
export interface ComposerProps {
  readonly state: OverviewPlanState;
  readonly pending: boolean;
  readonly blockedReason: string | null;
  readonly recoveryReason: string | null;
  readonly error: string | null;
  readonly onChoose: (outcome: PlanOutcome) => void;
  readonly onChange: (patch: Partial<OverviewPlanFields>) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}

function parentPatch(
  editor: ComposerProps["state"]["editorAtOpen"],
  parent: OverviewPlanFields["parent"],
): Partial<OverviewPlanFields> {
  return {
    parent,
    stageNames:
      parent.kind === "product"
        ? computeEffectiveStageNames([], ownedStagesForProject(editor.draft.section, parent.id))
        : [],
  };
}

function PlanStageStep({
  id,
  state: { fields, editorAtOpen },
  onChange,
}: Pick<ComposerProps, "state" | "onChange"> & { readonly id: string }) {
  const t = useTranslations("leadRecords");
  const stages =
    fields.parent.kind === "product"
      ? ownedStagesForProject(editorAtOpen.draft.section, fields.parent.id)
      : [];
  return (
    <StageStep
      id={id}
      stageNames={fields.stageNames}
      availableStages={stages}
      isDeadEnd={stages.length === 0}
      error={undefined}
      deadEndNotice={t("overview.plan.noStages")}
      onChange={(stageNames) => {
        onChange({ stageNames });
      }}
    />
  );
}

function ParentAndStages({
  id,
  state,
  onChange,
}: Pick<ComposerProps, "state" | "onChange"> & { readonly id: string }) {
  const { fields, editorAtOpen } = state;
  return (
    <div className="space-y-3 pt-2">
      <ParentPicker
        id={`${id}-parent`}
        value={fields.parent}
        products={editorAtOpen.view.viewModel.products}
        activities={editorAtOpen.view.viewModel.activityOptions}
        onChange={(parent) => {
          onChange(parentPatch(editorAtOpen, parent));
        }}
      />
      {fields.parent.kind === "product" &&
      !planProject(editorAtOpen.draft.section, fields.parent.id)?.unstaged ? (
        <PlanStageStep id={`${id}-stages`} state={state} onChange={onChange} />
      ) : null}
    </div>
  );
}

function OutcomeDetails({ state, onChange }: Pick<ComposerProps, "state" | "onChange">) {
  const t = useTranslations("leadRecords");
  const id = useId();
  // Opened once for an unresolved parent; afterwards only the user's own
  // toggling changes it, so choosing a Parent never collapses the section.
  const [open, setOpen] = useState(state.fields.parent.kind === "unresolved");
  return (
    <details
      open={open}
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className={`${BUTTON} cursor-pointer py-3 text-[var(--color-primary)]`}>
        {t("overview.plan.parentAndStages")}
      </summary>
      <ParentAndStages id={id} state={state} onChange={onChange} />
    </details>
  );
}

function outcomeField(outcome: PlanOutcome): "reason" | "planText" | "resultText" {
  if (outcome === "wont_do") return "reason";
  if (outcome === "plan_next") return "planText";
  return "resultText";
}

function outcomeLabel(outcome: PlanOutcome, t: AppTranslator<"leadRecords">): string {
  if (outcome === "wont_do") return t("overview.plan.whyWontDo");
  if (outcome === "plan_next") return t("overview.plan.nextCommitment");
  return t("overview.plan.thisUpdate");
}

function OutcomeTextarea({
  id,
  label,
  value,
  inputRef,
  onText,
}: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly inputRef?: RefObject<HTMLTextAreaElement | null>;
  readonly onText: (text: string) => void;
}) {
  return (
    <Field id={id} label={label}>
      <Textarea
        ref={inputRef}
        value={value}
        maxLength={MAX_OUTCOME_TEXT}
        onChange={(event) => {
          onText(event.target.value);
        }}
      />
    </Field>
  );
}

function OutcomeNotes({ state }: Pick<ComposerProps, "state">) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { outcome } = state.fields;
  return (
    <>
      {outcome === "plan_next" ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {nextPlanHint(state, locale)}
        </p>
      ) : null}
      {outcome === "wont_do" ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {t("overview.plan.reasonRecorded")}
        </p>
      ) : null}
    </>
  );
}

function OutcomeNextStep({
  id,
  state,
  onChange,
}: Pick<ComposerProps, "state" | "onChange"> & { readonly id: string }) {
  const t = useTranslations("leadRecords");
  return (
    <OutcomeTextarea
      id={id}
      label={t("overview.plan.nextStepOptional")}
      value={state.fields.nextStepText}
      onText={(nextStepText) => {
        onChange({ nextStepText });
      }}
    />
  );
}

function OutcomeMainText({
  id,
  outcome,
  state: { fields },
  inputRef,
  onChange,
}: Pick<ComposerProps, "state" | "onChange"> & {
  readonly id: string;
  readonly outcome: PlanOutcome;
  readonly inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const t = useTranslations("leadRecords");
  const field = outcomeField(outcome);
  return (
    <OutcomeTextarea
      id={id}
      label={outcomeLabel(outcome, t)}
      inputRef={inputRef}
      value={fields[field]}
      onText={(text) => {
        onChange({ [field]: text });
      }}
    />
  );
}

export function OutcomeFields({
  state,
  onChange,
}: Pick<ComposerProps, "state" | "onChange">): JSX.Element | null {
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const { fields } = state;
  useEffect(() => {
    input.current?.focus();
  }, [fields.outcome]);
  if (fields.outcome === null) return null;
  return (
    <div className="space-y-3">
      <OutcomeMainText
        id={`${id}-text`}
        outcome={fields.outcome}
        state={state}
        inputRef={input}
        onChange={onChange}
      />
      {fields.outcome === "continue" ? (
        <OutcomeNextStep id={`${id}-next`} state={state} onChange={onChange} />
      ) : null}
      <OutcomeNotes state={state} />
      <OutcomeDetails state={state} onChange={onChange} />
    </div>
  );
}
