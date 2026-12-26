"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import type { StatusOverviewItem, VerdictHandler } from "../../../../../report-sections";
import { CarriedItemsList } from "../guided-weekly-state/guided-carried-list";
import { useApplyFocus, useApplyResultFocus } from "../guided-weekly-state/use-apply-focus";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { CandidateRow } from "./guided-carry-parts";
import { type CarryApplyResult, destinationChoice } from "./guided-weekly-actions";
import type {
  CarriedSummaryItem,
  CarryCandidate,
  CarryDestination,
  CarryTally,
} from "./guided-weekly-model";

interface GuidedCarryStepProps {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly choices: Readonly<Record<string, CarryDestination>>;
  readonly pauseReasons: Readonly<Record<string, string>>;
  readonly pauseReasonsChecked: boolean;
  readonly failureMessage?: string | null | undefined;
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly busy: boolean;
  readonly historyIncomplete?: boolean;
  // The read failed: the register above states it and offers the retry.
  readonly historyFailed?: boolean;
  readonly actionsDisabled: boolean;
  readonly onChoose: (stableId: string, destination: CarryDestination) => void;
  readonly onPauseReason: (stableId: string, reason: string) => void;
  readonly onChooseAllThisWeek: () => void;
  readonly onApply: () => Promise<CarryApplyResult>;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
}

// Zeros say nothing: the line shows once a choice waits to be applied.
function CarryTallyLine({
  tally,
  visible,
}: {
  readonly tally: CarryTally;
  readonly visible: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <p
      role="status"
      data-testid="guided-carry-tally"
      className={visible ? "text-sm font-medium text-[var(--color-foreground)]" : "sr-only"}
    >
      {t("carry.tallyLabel")}:{" "}
      {t("carry.tally", {
        current: tally.current,
        next: tally.next,
        pause: tally.pause,
      })}
    </p>
  );
}

function CarryWarning(): JSX.Element {
  const t = useTranslations("guided");
  return (
    <span className="text-compact text-[var(--color-muted-foreground)]">{t("carry.warning")}</span>
  );
}

function CarryFailures({ message }: { readonly message?: string | null | undefined }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      data-testid="guided-carry-failures"
      className="border-b border-[var(--color-border-subtle)] px-4 py-2 text-sm text-[var(--color-destructive)]"
    >
      {message}
    </p>
  );
}

interface CarryActionBarProps {
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly hasUndecided: boolean;
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly applyRef: RefObject<HTMLButtonElement | null>;
  readonly onAllToThisWeek: () => void;
  readonly onApply: () => void;
}

function CarryActionButtons({ applyRef, ...props }: CarryActionBarProps): JSX.Element {
  const t = useTranslations("guided");
  const disabled = props.busy || props.actionsDisabled;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {props.hasUndecided && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={props.onAllToThisWeek}
        >
          {t("carry.allToThisWeek")}
        </Button>
      )}
      <Button
        ref={applyRef}
        type="button"
        size="sm"
        disabled={disabled || props.pendingCount === 0}
        onClick={props.onApply}
      >
        {t("carry.apply")}
      </Button>
    </div>
  );
}

function CarryActionBar(props: CarryActionBarProps): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="grid gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-[1_1_20rem] text-compact text-[var(--color-muted-foreground)]">
          {t("carry.hint")} <CarryWarning />
        </p>
        <CarryActionButtons {...props} />
      </div>
      <CarryTallyLine tally={props.tally} visible={props.pendingCount > 0} />
    </div>
  );
}

function awaitsDestination(candidate: CarryCandidate): boolean {
  const { source, batchEligible, storedDestination } = candidate;
  return source !== "prior-plan" && batchEligible && storedDestination === null;
}

function CarryStepFooter({
  onContinue,
  primary,
}: {
  readonly onContinue: () => void;
  readonly primary: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="flex justify-end px-4 py-3">
      <Button type="button" variant={primary ? "default" : "outline"} onClick={onContinue}>
        {t("carry.continue")}
      </Button>
    </div>
  );
}

interface CarryPendingProps extends GuidedCarryStepProps {
  readonly applyRef: RefObject<HTMLButtonElement | null>;
  readonly listRef: RefObject<HTMLUListElement | null>;
  readonly onApplyClick: () => Promise<void>;
}

function CarryCandidateList({ listRef, ...props }: CarryPendingProps): JSX.Element {
  const t = useTranslations("guided");
  const disabled = props.busy || props.actionsDisabled;
  return (
    <ul ref={listRef} aria-label={t("carry.listLabel")}>
      {props.candidates.map((candidate) => (
        <CandidateRow
          key={candidate.id}
          candidate={candidate}
          value={destinationChoice(candidate, props.choices)}
          pauseReason={props.pauseReasons[candidate.stableId] ?? ""}
          pauseReasonsChecked={props.pauseReasonsChecked}
          disabled={disabled}
          onChoose={(destination) => {
            props.onChoose(candidate.stableId, destination);
          }}
          onPauseReason={(reason) => {
            props.onPauseReason(candidate.stableId, reason);
          }}
          onVerdict={props.onVerdict}
          onKeptNext={props.onKeptNext}
          onOpenWork={props.onOpenWork}
        />
      ))}
    </ul>
  );
}

function CarryPending(props: CarryPendingProps): JSX.Element {
  return (
    <>
      <CarryActionBar
        tally={props.tally}
        pendingCount={props.pendingCount}
        hasUndecided={props.candidates.some(awaitsDestination)}
        busy={props.busy}
        actionsDisabled={props.actionsDisabled}
        applyRef={props.applyRef}
        onAllToThisWeek={props.onChooseAllThisWeek}
        onApply={() => void props.onApplyClick()}
      />
      <CarryCandidateList {...props} />
    </>
  );
}

function HistoryStatus({ incomplete }: { readonly incomplete: boolean }) {
  const t = useTranslations("guided");
  if (!incomplete) return null;
  return (
    <p
      role="status"
      className="border-b border-[var(--color-border-subtle)] px-4 py-3 text-sm text-[var(--color-muted-foreground)]"
    >
      {t("carry.historyIncomplete")}
    </p>
  );
}

function CarryBody(props: CarryPendingProps): JSX.Element | null {
  const t = useTranslations("guided");
  const { candidates, busy, failureMessage, historyIncomplete = false } = props;
  if (candidates.length > 0) return <CarryPending {...props} />;
  // Rows can leave the list before the server confirms the write.
  const settled = !failureMessage && !historyIncomplete;
  if (!busy && !settled) return null;
  return (
    <div className="px-4 py-6 text-sm text-[var(--color-muted-foreground)]">
      {busy ? <CarryWarning /> : t("carry.empty")}
    </div>
  );
}

export function GuidedCarryStep(props: GuidedCarryStepProps): JSX.Element {
  const { candidates, failureMessage, historyFailed = false } = props;
  const historyIncomplete = historyFailed || (props.historyIncomplete ?? false);
  const t = useTranslations("guided");
  const applyRef = useApplyFocus(props.pendingCount);
  const { listRef, summaryRef, apply } = useApplyResultFocus(props.onApply);
  return (
    <section
      aria-label={t("carry.sectionLabel")}
      data-testid="guided-carry-step"
      className="card-surface overflow-hidden rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)]"
    >
      <h2 className="sr-only">{t("carry.title")}</h2>
      <CarryFailures message={failureMessage} />
      <HistoryStatus incomplete={historyIncomplete && !historyFailed} />
      <CarryBody
        {...props}
        historyIncomplete={historyIncomplete}
        applyRef={applyRef}
        listRef={listRef}
        onApplyClick={apply}
      />
      <CarriedItemsList items={props.carriedItems} summaryRef={summaryRef} />
      <CarryStepFooter
        onContinue={props.onContinue}
        primary={candidates.length === 0 && !historyIncomplete}
      />
    </section>
  );
}
