"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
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

function GuidedWriteStepBar({
  disabled,
  onContinueToPreview,
}: {
  readonly disabled: boolean;
  readonly onContinueToPreview: () => void;
}) {
  return (
    <div className="card-surface flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)] px-4 py-3">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-[var(--color-foreground)]">Write &amp; plan</h2>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Add this week&apos;s updates and next week&apos;s plans. Paste multiple lines to split
          them into items.
        </p>
      </div>
      <Button type="button" disabled={disabled} onClick={onContinueToPreview}>
        Continue to Step 3: Preview &amp; submit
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
