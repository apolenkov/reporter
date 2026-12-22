"use client";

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
} from "./overview-plan-command";

const MAX_OUTCOME_TEXT = 500;
export const BUTTON =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50";
const FIELD =
  "w-full min-h-24 resize-y rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-card)] p-3 text-sm text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]";
export const CHOICES = [
  { value: "done" },
  { value: "continue" },
  { value: "plan_next" },
  { value: "wont_do" },
] as const;
export const ACTIVE_ITEM_CHOICES = CHOICES.filter(
  ({ value }) => value === "done" || value === "wont_do",
);

const CHOICE_LABEL_KEYS = {
  done: "overview.plan.done",
  continue: "overview.plan.continue",
  plan_next: "overview.plan.planNext",
  wont_do: "overview.plan.wontDo",
} as const;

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

function OutcomeDetails({ state, onChange }: Pick<ComposerProps, "state" | "onChange">) {
  const t = useTranslations("leadRecords");
  const id = useId();
  const { fields, editorAtOpen } = state;
  // Opened once for an unresolved parent; afterwards only the user's own
  // toggling changes it, so choosing a Parent never collapses the section.
  const [open, setOpen] = useState(fields.parent.kind === "unresolved");
  const stages =
    fields.parent.kind === "product"
      ? ownedStagesForProject(editorAtOpen.draft.section, fields.parent.id)
      : [];
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className={`${BUTTON} cursor-pointer py-3 text-[var(--color-primary)]`}>
        {t("overview.plan.parentAndStages")}
      </summary>
      <div className="space-y-3 pt-2">
        <ParentPicker
          id={`${id}-parent`}
          value={fields.parent}
          products={editorAtOpen.view.viewModel.products}
          activities={editorAtOpen.view.viewModel.activityOptions}
          onChange={(parent) =>
            onChange({
              parent,
              stageNames:
                parent.kind === "product"
                  ? computeEffectiveStageNames(
                      [],
                      ownedStagesForProject(editorAtOpen.draft.section, parent.id),
                    )
                  : [],
            })
          }
        />
        {fields.parent.kind === "product" ? (
          <StageStep
            id={`${id}-stages`}
            stageNames={fields.stageNames}
            availableStages={stages}
            isDeadEnd={stages.length === 0}
            error={undefined}
            deadEndNotice={t("overview.plan.noStages")}
            onChange={(stageNames) => onChange({ stageNames })}
          />
        ) : null}
      </div>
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

function OutcomeFields({ state, onChange }: Pick<ComposerProps, "state" | "onChange">) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const { fields } = state;
  useEffect(() => {
    input.current?.focus();
  }, [fields.outcome]);
  if (fields.outcome === null) return null;
  const field = outcomeField(fields.outcome);
  const label = outcomeLabel(fields.outcome, t);
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${id}-text`} className="mb-1 block text-sm font-semibold">
          {label}
        </label>
        <textarea
          ref={input}
          id={`${id}-text`}
          className={FIELD}
          value={fields[field]}
          maxLength={MAX_OUTCOME_TEXT}
          onChange={(event) => onChange({ [field]: event.target.value })}
        />
      </div>
      {fields.outcome === "continue" ? (
        <div>
          <label htmlFor={`${id}-next`} className="mb-1 block text-sm font-semibold">
            {t("overview.plan.nextStepOptional")}
          </label>
          <textarea
            id={`${id}-next`}
            className={FIELD}
            value={fields.nextStepText}
            maxLength={MAX_OUTCOME_TEXT}
            onChange={(event) => onChange({ nextStepText: event.target.value })}
          />
        </div>
      ) : null}
      {fields.outcome === "plan_next" ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {nextPlanHint(state, locale)}
        </p>
      ) : null}
      {fields.outcome === "wont_do" ? (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {t("overview.plan.reasonRecorded")}
        </p>
      ) : null}
      <OutcomeDetails state={state} onChange={onChange} />
    </div>
  );
}

export function OutcomeChoices({
  state,
  choices,
  firstChoice,
  onChoose,
  onChange,
}: Pick<ComposerProps, "state" | "onChoose" | "onChange"> & {
  readonly choices: readonly (typeof CHOICES)[number][];
  readonly firstChoice: RefObject<HTMLButtonElement | null>;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  const choiceLabel = (value: (typeof CHOICES)[number]["value"]) => t(CHOICE_LABEL_KEYS[value]);
  return (
    <>
      <div
        role="group"
        aria-label={t("overview.plan.planOutcomeAria")}
        className="flex flex-wrap gap-2"
      >
        {choices.map((choice, index) => (
          <button
            key={choice.value}
            ref={index === 0 ? firstChoice : undefined}
            type="button"
            aria-pressed={state.fields.outcome === choice.value}
            className={`${BUTTON} border border-[var(--color-border-strong)] aria-pressed:bg-[var(--color-surface-hover)]`}
            onClick={() => onChoose(choice.value)}
          >
            {choiceLabel(choice.value)}
          </button>
        ))}
      </div>
      <OutcomeFields state={state} onChange={onChange} />
    </>
  );
}
