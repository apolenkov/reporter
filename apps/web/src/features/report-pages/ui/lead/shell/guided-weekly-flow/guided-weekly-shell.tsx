"use client";

import type { JSX } from "react";

import type {
  LeadSubmitReadiness,
  StatusOverviewItem,
  StatusOverviewModel,
  VerdictHandler,
} from "../../../../../report-sections";
import { LeadWeekSteps } from "../../week-page/lead-week-steps";
import { useProductJump } from "../guided-weekly-state/use-product-jump";
import { useStepStart } from "../guided-weekly-state/use-step-start";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { OpenWorkRegisterQuery } from "../use-open-work-register/use-open-work-register";
import { GuidedCarryStep } from "./guided-carry-step";
import { GuidedPreviewStep } from "./guided-preview-step";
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
  onContinue,
}: {
  readonly guided: GuidedWeeklyFlowHandle;
  readonly openWork: GuidedWeeklyShellProps["openWork"];
  readonly canStartAction: boolean;
  readonly onVerdict: VerdictHandler;
  readonly onOpenWork: (target: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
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
        onContinue={onContinue}
      />
    </>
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
  const chooseStep = useStepStart(guided.step, guided.setStep);
  if (!active) return writeBody;
  const currentCount = model.units.reduce(
    (sum, unit) => sum + unit.columns.currentWeek.items.length,
    0,
  );
  const nextCount = model.units.reduce((sum, unit) => sum + unit.columns.nextWeek.items.length, 0);
  return (
    <>
      <LeadWeekSteps
        activeStep={guided.step}
        openCarryCount={guided.pendingCarryCount}
        carriedCount={guided.placedCarryCount}
        currentCount={currentCount}
        nextCount={nextCount}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={chooseStep}
      />
      {guided.step === "carry" && (
        <GuidedCarryPanels
          guided={guided}
          openWork={openWork}
          canStartAction={canStartAction}
          onVerdict={onVerdict}
          onOpenWork={onOpenWork}
          onContinue={() => chooseStep("write")}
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
          onClarifyRecord={onClarifyRecord}
          onRequestSubmit={onRequestSubmit}
        />
      )}
    </>
  );
}
