"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../i18n/provider";
import type {
  LeadSubmitReadiness,
  StatusOverviewItem,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import { carryStepBadge } from "../guided-weekly-state/guided-weekly-carry-support";
import { useProductJump } from "../guided-weekly-state/use-product-jump";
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
  readonly onClarifyRecord: (target: NonNullable<StatusOverviewItem["editTarget"]>) => void;
  readonly onRequestSubmit: () => void;
  // Step 1 lists older open work, so a failed read must be visible there too.
  readonly openWork: OpenWorkRegisterQuery;
  readonly writeBody: JSX.Element;
}

function GuidedCarryPanels({
  guided,
  openWork,
  canStartAction,
  onVerdict,
  onOpenWork,
}: {
  readonly guided: GuidedWeeklyFlowHandle;
  readonly openWork: GuidedWeeklyShellProps["openWork"];
  readonly canStartAction: boolean;
  readonly onVerdict: VerdictHandler;
  readonly onOpenWork: (target: OpenWorkRegisterItem) => void;
}): JSX.Element {
  return (
    <>
      <OpenWorkRegister
        query={{ ...openWork, openItems: [], terminalItems: [] }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={onOpenWork}
      />
      <GuidedCarryStep
        key={guided.reportId}
        candidates={guided.candidates}
        carriedItems={guided.carriedItems}
        choices={guided.choices}
        pauseReasons={guided.pauseReasons}
        pauseReasonsChecked={guided.pauseReasonsChecked}
        failureMessage={guided.applyFailureMessage}
        tally={guided.tally}
        pendingCount={guided.pendingCount}
        busy={guided.carryBusy}
        actionsDisabled={!canStartAction}
        onChoose={guided.choose}
        onPauseReason={guided.setPauseReason}
        onChooseAllThisWeek={guided.chooseAllThisWeek}
        onApply={guided.applyDestinations}
        onVerdict={onVerdict}
        onKeptNext={guided.markKeptNext}
        onOpenWork={onOpenWork}
        onContinue={() => guided.setStep("write")}
      />
    </>
  );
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
  onClarifyRecord,
  onRequestSubmit,
  openWork,
  writeBody,
}: GuidedWeeklyShellProps): JSX.Element {
  useProductJump(guided.reportId, pendingInput, guided.setStep);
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
        openCarryCount={guided.pendingCarryCount}
        carriedCount={guided.placedCarryCount}
        currentCount={currentCount}
        nextCount={nextCount}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={guided.setStep}
      />
      {guided.step === "carry" && (
        <GuidedCarryPanels
          guided={guided}
          openWork={openWork}
          canStartAction={canStartAction}
          onVerdict={onVerdict}
          onOpenWork={onOpenWork}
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
          onClarifyRecord={onClarifyRecord}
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

function buildSteps(
  t: AppTranslator<"guided">,
  counts: Pick<
    GuidedStepperProps,
    "openCarryCount" | "carriedCount" | "currentCount" | "nextCount" | "blockerCount"
  >,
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
    <li className="min-w-0 h-full">
      <Button
        variant="bare"
        type="button"
        disabled={disabled && !active}
        aria-current={active ? "step" : undefined}
        data-guided-step={step.id}
        onClick={() => onSelectStep(step.id)}
        className={`flex h-full min-h-[var(--touch-target-min)] w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border px-3 py-2 text-left transition-colors ${
          active
            ? "border-[var(--color-toggle-active)] bg-[var(--color-toggle-active)] text-[var(--color-primary-foreground)]"
            : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)]"
        }`}
      >
        <span className="min-w-0 flex-1 basis-36">
          <span className="block text-sm font-semibold">{step.title}</span>
          <span
            className={`block text-xs ${active ? "opacity-80" : "text-[var(--color-muted-foreground)]"}`}
          >
            {step.description}
          </span>
        </span>
        <span
          className={`max-w-full shrink-0 rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold ${
            active
              ? "bg-[var(--color-primary-foreground)]/20 text-[var(--color-primary-foreground)]"
              : "bg-[var(--color-muted)] text-[var(--color-foreground)]"
          }`}
        >
          {step.badge}
        </span>
      </Button>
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
