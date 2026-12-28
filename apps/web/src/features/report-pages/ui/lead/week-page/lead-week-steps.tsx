"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId } from "react";

import { type AppTranslator, useTranslations } from "../../../../../i18n/provider";
import type { GuidedWeeklyStep } from "../shell/guided-weekly-flow/guided-weekly-model";
import { carryStepBadge } from "../shell/guided-weekly-state/guided-weekly-carry-support";

export interface LeadWeekStepsProps {
  readonly activeStep: GuidedWeeklyStep;
  /** An incomplete history must not announce a partial count or an empty week. */
  readonly openCarryCount: number | null;
  readonly carriedCount: number;
  readonly currentCount: number;
  readonly nextCount: number;
  readonly blockerCount: number;
  readonly disabled: boolean;
  readonly onSelectStep: (step: GuidedWeeklyStep) => void;
}

interface StepDefinition {
  readonly id: GuidedWeeklyStep;
  readonly title: string;
  readonly shortTitle?: string | undefined;
  readonly description: string;
  readonly count: number; // shown beside the title when above zero
}

function carryStep(
  t: AppTranslator<"guided">,
  { openCarryCount, carriedCount }: LeadWeekStepsProps,
): StepDefinition {
  const description = t("stepper.step1.description");
  return {
    id: "carry",
    title: t("stepper.step1.title"),
    shortTitle: t("stepper.step1.short"),
    description:
      openCarryCount === null
        ? description
        : `${description}. ${carryStepBadge(t, openCarryCount, carriedCount)}`,
    count: openCarryCount ?? 0,
  };
}

function buildSteps(
  t: AppTranslator<"guided">,
  counts: LeadWeekStepsProps,
): readonly StepDefinition[] {
  const { currentCount, nextCount, blockerCount } = counts;
  const readiness =
    blockerCount > 0 ? t("stepper.step3.toFix", { count: blockerCount }) : t("stepper.step3.ready");
  return [
    carryStep(t, counts),
    {
      id: "write",
      title: t("stepper.step2.title"),
      description: `${t("stepper.step2.description")}. ${t("stepper.step2.badge", { current: currentCount, next: nextCount })}`,
      count: 0,
    },
    {
      id: "preview",
      title: t("stepper.step3.title"),
      description: `${t("stepper.step3.description")}. ${readiness}`,
      count: blockerCount,
    },
  ];
}

function StepTitle({ step }: { readonly step: StepDefinition }): JSX.Element {
  if (!step.shortTitle) return <span>{step.title}</span>;
  return (
    <>
      <span aria-hidden="true" className="md:hidden">
        {step.shortTitle}
      </span>
      <span className="max-md:sr-only">{step.title}</span>
    </>
  );
}

function StepCount({ count }: { readonly count: number }): JSX.Element | null {
  return count > 0 ? (
    <span
      aria-hidden="true"
      className="rounded-[var(--radius-pill)] bg-[var(--color-status-at-risk-bg)] px-1.5 text-xs font-semibold text-[var(--color-status-at-risk-fg)]"
    >
      {count}
    </span>
  ) : null;
}

function stepTabClassName(active: boolean): string {
  return `-mb-px inline-flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] max-w-full items-center gap-1.5 border-b-2 text-left text-sm ${
    active
      ? "border-[var(--color-brand-accent)] font-semibold text-[var(--color-foreground)]"
      : "border-transparent text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]"
  }`;
}

interface StepTabProps {
  readonly step: StepDefinition;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly onSelectStep: (step: GuidedWeeklyStep) => void;
}

function StepTab({ step, active, disabled, onSelectStep }: StepTabProps): JSX.Element {
  const descriptionId = useId();
  return (
    <li className="min-w-0">
      <Button
        variant="bare"
        type="button"
        disabled={disabled && !active}
        aria-current={active ? "step" : undefined}
        aria-describedby={descriptionId}
        data-guided-step={step.id}
        onClick={() => {
          onSelectStep(step.id);
        }}
        className={stepTabClassName(active)}
      >
        <StepTitle step={step} />
        <StepCount count={step.count} />
      </Button>
      <span id={descriptionId} hidden>
        {step.description}
      </span>
    </li>
  );
}

export function LeadWeekSteps(props: LeadWeekStepsProps): JSX.Element {
  const t = useTranslations("guided");
  return (
    <nav aria-label={t("stepper.navLabel")} className="min-w-0 flex-auto">
      <ol
        aria-label={t("stepper.listLabel")}
        className="flex min-w-0 flex-wrap gap-x-2 border-[var(--color-border)] max-md:border-b md:gap-x-5"
      >
        {buildSteps(t, props).map((step) => (
          <StepTab
            key={step.id}
            step={step}
            active={step.id === props.activeStep}
            disabled={props.disabled}
            onSelectStep={props.onSelectStep}
          />
        ))}
      </ol>
    </nav>
  );
}
