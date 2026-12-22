"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import type {
  LeadSubmitReadiness,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { OpenWorkRegisterQuery } from "../use-open-work-register/use-open-work-register";
import { GuidedCarryStep } from "./guided-carry-step";
import { GuidedPreviewStep } from "./guided-preview-step";
import type { GuidedWeeklyStep } from "./guided-weekly-model";
import type { GuidedWeeklyFlowHandle } from "./use-guided-weekly-flow";

interface GuidedWeeklyShellProps {
  readonly active: boolean;
  readonly guided: GuidedWeeklyFlowHandle;
  readonly model: StatusOverviewModel;
  readonly readiness: LeadSubmitReadiness;
  readonly hasUnansweredPlans: boolean;
  readonly pendingInput: boolean;
  readonly canStartAction: boolean;
  readonly submitDisabled: boolean;
  readonly onVerdict: VerdictHandler;
  readonly onOpenWork: (target: OpenWorkRegisterItem) => void;
  readonly onRequestSubmit: () => void;
  // Step 1 lists older open work, so a failed read must be visible there too.
  readonly openWork: OpenWorkRegisterQuery;
  readonly writeBody: JSX.Element;
}

function GuidedWriteStepBar({
  disabled,
  onContinueToPreview,
}: {
  readonly disabled: boolean;
  readonly onContinueToPreview: () => void;
}) {
  const t = useTranslations("guided");
  return (
    <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)] px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-[var(--color-foreground)]">
          {t("write.title")}
        </h2>
        <p className="text-compact text-[var(--color-muted-foreground)]">{t("write.hint")}</p>
      </div>
      <Button type="button" disabled={disabled} onClick={onContinueToPreview}>
        {t("write.continue")}
      </Button>
    </div>
  );
}

export function GuidedWeeklyShell({
  active,
  guided,
  model,
  readiness,
  hasUnansweredPlans,
  pendingInput,
  canStartAction,
  submitDisabled,
  onVerdict,
  onOpenWork,
  onRequestSubmit,
  openWork,
  writeBody,
}: GuidedWeeklyShellProps): JSX.Element {
  if (!active) return writeBody;
  const currentCount = model.units.reduce(
    (sum, unit) => sum + unit.columns.currentWeek.items.length,
    0,
  );
  const nextCount = model.units.reduce((sum, unit) => sum + unit.columns.nextWeek.items.length, 0);
  return (
    <>
      <GuidedStepper
        activeStep={guided.step}
        openCarryCount={guided.candidates.length}
        carriedCount={guided.carriedItems.length}
        currentCount={currentCount}
        nextCount={nextCount}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={guided.setStep}
      />
      {guided.step === "carry" && (
        <OpenWorkRegister
          query={{ ...openWork, openItems: [], terminalItems: [] }}
          actionsDisabled={false}
          disabledReason={null}
          onOpen={onOpenWork}
        />
      )}
      {guided.step === "carry" && (
        <GuidedCarryStep
          key={guided.reportId}
          candidates={guided.candidates}
          carriedItems={guided.carriedItems}
          busy={guided.carryBusy}
          actionsDisabled={!canStartAction}
          onBatchCarry={guided.batchCarry}
          onVerdict={onVerdict}
          onKeptNext={guided.markKeptNext}
          onOpenWork={onOpenWork}
          onContinue={() => guided.setStep("write")}
        />
      )}
      {guided.step === "write" && (
        <>
          <GuidedWriteStepBar
            disabled={pendingInput}
            onContinueToPreview={() => guided.setStep("preview")}
          />
          {writeBody}
        </>
      )}
      {guided.step === "preview" && (
        <GuidedPreviewStep
          model={model}
          readiness={readiness}
          hasUnansweredPlans={hasUnansweredPlans}
          pendingInput={pendingInput}
          submitDisabled={submitDisabled}
          onBackToEdit={() => guided.setStep("write")}
          onRequestSubmit={onRequestSubmit}
        />
      )}
    </>
  );
}

interface GuidedStepperProps {
  readonly activeStep: GuidedWeeklyStep;
  readonly openCarryCount: number;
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
  readonly description: string;
  readonly badge: string;
}

type GuidedTranslator = AppTranslator<"guided">;

function carryStepBadge(t: GuidedTranslator, openCarryCount: number, carriedCount: number): string {
  if (openCarryCount > 0) return t("stepper.step1.open", { count: openCarryCount });
  if (carriedCount > 0) return t("stepper.step1.carried", { count: carriedCount });
  return t("stepper.step1.allHandled");
}

function buildSteps(
  t: GuidedTranslator,
  counts: {
    readonly openCarryCount: number;
    readonly carriedCount: number;
    readonly currentCount: number;
    readonly nextCount: number;
    readonly blockerCount: number;
  },
): readonly StepDefinition[] {
  return [
    {
      id: "carry",
      title: t("stepper.step1.title"),
      description: t("stepper.step1.description"),
      badge: carryStepBadge(t, counts.openCarryCount, counts.carriedCount),
    },
    {
      id: "write",
      title: t("stepper.step2.title"),
      description: t("stepper.step2.description"),
      badge: t("stepper.step2.badge", { current: counts.currentCount, next: counts.nextCount }),
    },
    {
      id: "preview",
      title: t("stepper.step3.title"),
      description: t("stepper.step3.description"),
      badge:
        counts.blockerCount > 0
          ? t("stepper.step3.toFix", { count: counts.blockerCount })
          : t("stepper.step3.ready"),
    },
  ];
}

function StepButton({
  step,
  active,
  disabled,
  onSelectStep,
}: {
  readonly step: StepDefinition;
  readonly active: boolean;
  readonly disabled: boolean;
  readonly onSelectStep: (step: GuidedWeeklyStep) => void;
}): JSX.Element {
  return (
    <li className="min-w-0">
      <button
        type="button"
        disabled={disabled && !active}
        aria-current={active ? "step" : undefined}
        data-guided-step={step.id}
        onClick={() => onSelectStep(step.id)}
        className={`flex min-h-[var(--touch-target-min)] w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-55 ${
          active
            ? "border-[var(--color-toggle-active)] bg-[var(--color-toggle-active)] text-[var(--color-on-dark)]"
            : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)]"
        }`}
      >
        <span className="min-w-0 flex-1 basis-52">
          <span className="block text-sm font-semibold">{step.title}</span>
          <span
            className={`block text-xs ${active ? "opacity-80" : "text-[var(--color-muted-foreground)]"}`}
          >
            {step.description}
          </span>
        </span>
        <span
          className={`shrink-0 rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold ${
            active
              ? "bg-white/20 text-[var(--color-on-dark)]"
              : "bg-[var(--color-muted)] text-[var(--color-foreground)]"
          }`}
        >
          {step.badge}
        </span>
      </button>
    </li>
  );
}

function GuidedStepper({
  activeStep,
  openCarryCount,
  carriedCount,
  currentCount,
  nextCount,
  blockerCount,
  disabled,
  onSelectStep,
}: GuidedStepperProps): JSX.Element {
  const t = useTranslations("guided");
  const steps = buildSteps(t, {
    openCarryCount,
    carriedCount,
    currentCount,
    nextCount,
    blockerCount,
  });

  return (
    <nav aria-label={t("stepper.navLabel")} className="min-w-0">
      <ol aria-label={t("stepper.listLabel")} className="grid gap-2 md:grid-cols-3">
        {steps.map((step) => (
          <StepButton
            key={step.id}
            step={step}
            active={step.id === activeStep}
            disabled={disabled}
            onSelectStep={onSelectStep}
          />
        ))}
      </ol>
    </nav>
  );
}
