"use client";

import type { JSX } from "react";

import {
  type LeadSubmitReadiness,
  type ReportHealthPulse,
  type StatusOverviewItem,
  type StatusOverviewModel,
  UnitCollapseAll,
  type VerdictHandler,
} from "../../../../../report-sections";
import { LeadWeekSteps } from "../../week-page/lead-week-steps";
import { useProductJump } from "../guided-weekly-state/use-product-jump";
import { useStepStart } from "../guided-weekly-state/use-step-start";
import { OpenWorkRegister } from "../lead-status-overview-2/open-work-register/open-work-register";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import type { OpenWorkRegisterQuery } from "../use-open-work-register/use-open-work-register";
import { GuidedCarryStep } from "./guided-carry-step";
import { GuidedPreviewStep } from "./guided-preview-step";
import type { GuidedWeeklyFlowHandle } from "./use-guided-weekly-flow";

interface GuidedWeeklyShellProps {
  readonly active: boolean;
  readonly guided: GuidedWeeklyFlowHandle;
  readonly model: StatusOverviewModel;
  readonly health: ReportHealthPulse;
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

interface GuidedCarryProps extends Pick<
  GuidedWeeklyShellProps,
  "guided" | "onVerdict" | "onOpenWork"
> {
  readonly canStartAction: boolean;
  readonly onContinue: () => void;
  readonly historyIncomplete: boolean;
  readonly historyFailed: boolean;
}

function GuidedCarryForm({ guided, canStartAction, ...handlers }: GuidedCarryProps): JSX.Element {
  return (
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
      selectedIds={guided.selectedIds}
      selectionCount={guided.selectionCount}
      allMarkableSelected={guided.allMarkableSelected}
      busy={guided.carryBusy}
      actionsDisabled={!canStartAction}
      onChoose={guided.choose}
      onPauseReason={guided.setPauseReason}
      onToggleSelected={guided.toggleSelected}
      onSelectAllRows={guided.selectAllRows}
      onChooseForSelected={guided.chooseForSelected}
      onApply={guided.applyDestinations}
      onKeptNext={guided.markKeptNext}
      {...handlers}
    />
  );
}

function GuidedCarryPanels({
  openWork,
  ...carry
}: Omit<GuidedCarryProps, "historyIncomplete" | "historyFailed"> & {
  readonly openWork: GuidedWeeklyShellProps["openWork"];
}): JSX.Element {
  return (
    <>
      <OpenWorkRegister
        query={{
          ...openWork,
          openItems: [],
          terminalItems: [],
          isLoading: openWork.isLoading && Boolean(openWork.error),
        }}
        actionsDisabled={false}
        disabledReason={null}
        onOpen={carry.onOpenWork}
      />
      <GuidedCarryForm
        {...carry}
        historyIncomplete={openWork.isLoading || openWork.error !== null}
        historyFailed={openWork.error !== null}
      />
    </>
  );
}

function entryCount(model: StatusOverviewModel, week: "currentWeek" | "nextWeek"): number {
  return model.units.reduce((sum, unit) => sum + unit.columns[week].items.length, 0);
}

function GuidedSteps({
  guided,
  model,
  readiness,
  pendingInput,
  onSelectStep,
}: Pick<GuidedWeeklyShellProps, "guided" | "model" | "readiness" | "pendingInput"> & {
  readonly onSelectStep: (step: GuidedWeeklyFlowHandle["step"]) => void;
}): JSX.Element {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4">
      <LeadWeekSteps
        activeStep={guided.step}
        openCarryCount={guided.pendingCarryCount}
        carriedCount={guided.placedCarryCount}
        currentCount={entryCount(model, "currentWeek")}
        nextCount={entryCount(model, "nextWeek")}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={onSelectStep}
      />
      {guided.step === "write" && (
        <UnitCollapseAll unitKeys={model.units.map((unit) => unit.key)} />
      )}
    </div>
  );
}

function GuidedPreview(
  props: GuidedWeeklyShellProps & { readonly returnToWrite: () => void },
): JSX.Element {
  return (
    <GuidedPreviewStep
      model={props.model}
      health={props.health}
      readiness={props.readiness}
      hasUnansweredPlans={props.hasUnansweredPlans}
      pendingInput={props.pendingInput}
      submitDisabled={props.submitDisabled}
      onReturn={props.returnToWrite}
      onBackToEdit={() => {
        props.guided.setStep("write");
      }}
      onClarifyRecord={props.onClarifyRecord}
      onRequestSubmit={props.onRequestSubmit}
    />
  );
}

export function GuidedWeeklyShell(props: GuidedWeeklyShellProps): JSX.Element {
  const { guided, pendingInput, writeBody } = props;
  useProductJump(guided.reportId, pendingInput, guided.setStep);
  const chooseStep = useStepStart(guided.step, guided.setStep, props.active && !pendingInput);
  const write = () => {
    chooseStep("write");
  };
  if (!props.active) return writeBody;
  return (
    <>
      <GuidedSteps {...props} onSelectStep={chooseStep} />
      {guided.step === "carry" && (
        <GuidedCarryPanels
          guided={guided}
          openWork={props.openWork}
          canStartAction={props.canStartAction}
          onVerdict={props.onVerdict}
          onOpenWork={props.onOpenWork}
          onContinue={write}
        />
      )}
      {guided.step === "write" && writeBody}
      {guided.step === "preview" && <GuidedPreview {...props} returnToWrite={write} />}
    </>
  );
}
