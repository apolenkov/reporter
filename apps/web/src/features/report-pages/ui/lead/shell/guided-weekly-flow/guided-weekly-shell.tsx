"use client";

import type { JSX } from "react";

import type {
  LeadSubmitReadiness,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import { GuidedCarryStep } from "./guided-carry-step";
import { GuidedPreviewStep } from "./guided-preview-step";
import { GuidedStepper } from "./guided-stepper";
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
  readonly writeBody: JSX.Element;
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
        currentCount={currentCount}
        nextCount={nextCount}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={guided.setStep}
      />
      {guided.step === "carry" && (
        <GuidedCarryStep
          candidates={guided.candidates}
          busy={guided.carryBusy}
          actionsDisabled={!canStartAction}
          onBatchCarry={guided.batchCarry}
          onVerdict={onVerdict}
          onKeptNext={guided.markKeptNext}
          onOpenWork={onOpenWork}
          onContinue={() => guided.setStep("write")}
        />
      )}
      {guided.step === "write" && writeBody}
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
