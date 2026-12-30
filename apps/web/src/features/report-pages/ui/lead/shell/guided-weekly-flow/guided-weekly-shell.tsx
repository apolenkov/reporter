"use client";

import type { JSX } from "react";
import { flushSync } from "react-dom";

import {
  type LeadSubmitReadiness,
  type ReportHealthPulse,
  type StatusOverviewItem,
  type StatusOverviewModel,
  UnitCollapseAll,
} from "../../../../../report-sections";
import { focusBlockers } from "../../chrome/overview-completion-focus/overview-completion-focus";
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
  readonly onOpenWork: (target: OpenWorkRegisterItem) => void;
  readonly onClarifyRecord: (target: NonNullable<StatusOverviewItem["editTarget"]>) => void;
  readonly onRequestSubmit: () => void;
  // Step 1 lists older open work, so a failed read must be visible there too.
  readonly openWork: OpenWorkRegisterQuery;
  readonly writeBody: JSX.Element;
}

interface GuidedCarryProps extends Pick<
  GuidedWeeklyShellProps,
  "guided" | "canStartAction" | "onOpenWork"
> {
  readonly onContinue: () => void;
  readonly previousPlanNotice?: string | undefined;
  readonly historyLoading: boolean;
  readonly historyFailed: boolean;
}

function GuidedCarryForm({ guided, canStartAction, ...handlers }: GuidedCarryProps): JSX.Element {
  return (
    <GuidedCarryStep
      key={guided.reportId}
      candidates={guided.candidates}
      carriedItems={guided.carriedItems}
      failureMessage={guided.answerFailureMessage}
      markedIds={guided.markedIds}
      selectedIds={guided.selectedIds}
      allMarkableSelected={guided.allMarkableSelected}
      writingIds={guided.writingIds}
      busy={guided.carryBusy}
      actionsDisabled={!canStartAction}
      onToggleSelected={guided.toggleSelected}
      onSelectAllRows={guided.selectAllRows}
      onAnswer={guided.answer}
      onAnswerMarked={guided.answerMarked}
      {...handlers}
    />
  );
}

// What needs an answer comes first: a failed read above it, the closed work below it.
function GuidedCarryPanels({
  openWork,
  ...carry
}: Omit<GuidedCarryProps, "historyLoading" | "historyFailed"> & {
  readonly openWork: GuidedWeeklyShellProps["openWork"];
}): JSX.Element {
  const historyFailed = openWork.error !== null;
  const register = {
    actionsDisabled: !carry.canStartAction,
    disabledReason: null,
    onOpen: carry.onOpenWork,
  };
  const notice = { ...openWork, openItems: [], terminalItems: [] };
  const closed = { ...openWork, openItems: [], isLoading: false, error: null, stale: undefined };
  return (
    <>
      <OpenWorkRegister
        query={{ ...notice, isLoading: openWork.isLoading && historyFailed }}
        {...register}
      />
      <GuidedCarryForm
        {...carry}
        historyLoading={openWork.isLoading}
        historyFailed={historyFailed}
      />
      {(!openWork.isLoading || historyFailed) && <OpenWorkRegister query={closed} {...register} />}
    </>
  );
}

function entryCount(model: StatusOverviewModel, week: "currentWeek" | "nextWeek"): number {
  return model.units.reduce((sum, unit) => sum + unit.columns[week].items.length, 0);
}

function carryCount(
  openWork: OpenWorkRegisterQuery,
  model: StatusOverviewModel,
  guided: GuidedWeeklyFlowHandle,
): number | null {
  if (openWork.isLoading || openWork.error !== null) return null;
  // A completed carry is still known even if the previous plan is unavailable.
  const { pendingCarryCount, carriedItems } = guided;
  if (model.previousPlanNotice && pendingCarryCount === 0 && carriedItems.length === 0) return null;
  return pendingCarryCount;
}

type GuidedStepsProps = Pick<
  GuidedWeeklyShellProps,
  "guided" | "model" | "readiness" | "pendingInput" | "openWork"
> & {
  readonly onSelectStep: (step: GuidedWeeklyFlowHandle["step"]) => void;
};

function GuidedSteps(props: GuidedStepsProps): JSX.Element {
  const { guided, model, readiness, pendingInput, openWork, onSelectStep } = props;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 border-[var(--color-border)] md:border-b">
      <LeadWeekSteps
        activeStep={guided.step}
        openCarryCount={carryCount(openWork, model, guided)}
        carriedCount={guided.carriedItems.length}
        currentCount={entryCount(model, "currentWeek")}
        nextCount={entryCount(model, "nextWeek")}
        blockerCount={readiness.blockingIssues.length}
        disabled={pendingInput}
        onSelectStep={(step) => {
          if (step !== "preview" || readiness.blockingIssues.length === 0) {
            onSelectStep(step);
            return;
          }
          flushSync(() => {
            onSelectStep(step);
          });
          focusBlockers();
        }}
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
          previousPlanNotice={props.model.previousPlanNotice}
          openWork={props.openWork}
          canStartAction={props.canStartAction}
          onOpenWork={props.onOpenWork}
          onContinue={write}
        />
      )}
      {guided.step === "write" && writeBody}
      {guided.step === "preview" && <GuidedPreview {...props} returnToWrite={write} />}
    </>
  );
}
