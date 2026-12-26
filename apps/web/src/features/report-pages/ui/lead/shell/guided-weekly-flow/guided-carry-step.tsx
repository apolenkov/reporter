"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import type { StatusOverviewItem, VerdictHandler } from "../../../../../report-sections";
import { CarriedItemsList } from "../guided-weekly-state/guided-carried-list";
import { useApplyFocus, useApplyResultFocus } from "../guided-weekly-state/use-apply-focus";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { CarryActionBar, CarryWarning } from "./carry-batch/guided-carry-action-bar";
import { CandidateRow } from "./guided-carry-parts";
import {
  awaitsDestinationRow,
  type CarryApplyResult,
  destinationChoice,
} from "./guided-weekly-actions";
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
  readonly selectedIds: ReadonlySet<string>;
  readonly selectionCount: number;
  readonly allMarkableSelected: boolean;
  readonly busy: boolean;
  readonly historyIncomplete?: boolean;
  // The read failed: the register above states it and offers the retry.
  readonly historyFailed?: boolean;
  readonly actionsDisabled: boolean;
  readonly onChoose: (stableId: string, destination: CarryDestination) => void;
  readonly onPauseReason: (stableId: string, reason: string) => void;
  readonly onToggleSelected: (stableId: string) => void;
  readonly onSelectAllRows: (mark: boolean) => void;
  readonly onChooseForSelected: (destination: CarryDestination) => void;
  readonly onApply: () => Promise<CarryApplyResult>;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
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

const PRIOR_PLAN_SOURCE = "prior-plan";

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
      {/* Same size as the action-bar buttons: one button form on this screen. */}
      <Button
        type="button"
        variant={primary ? "default" : "outline"}
        size="sm"
        onClick={onContinue}
      >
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

type CarryRowHandlers = Omit<
  CarryPendingProps,
  | "candidates"
  | "items"
  | "listRef"
  | "applyRef"
  | "onApplyClick"
  | "selectionCount"
  | "allMarkableSelected"
  | "onSelectAllRows"
  | "onChooseForSelected"
> & {
  readonly items: readonly CarryCandidate[];
};

// A prior plan answers “what became of last week's plan”; other rows choose
// where an unfinished item is carried. Two captions, so the two button sets
// are never mistaken for one another.
function CarryCandidateGroup({
  items,
  heading,
  listLabel,
  listRef,
  ...props
}: CarryRowHandlers & {
  readonly heading: string;
  readonly listLabel: string;
  readonly listRef?: RefObject<HTMLUListElement | null>;
}): JSX.Element {
  return (
    <section>
      <h3 className="px-4 pt-3 text-sm font-semibold text-[var(--color-muted-foreground)]">
        {heading}
      </h3>
      <ul ref={listRef} aria-label={listLabel}>
        {items.map((candidate) => (
          <GroupRow key={candidate.id} candidate={candidate} {...props} />
        ))}
      </ul>
    </section>
  );
}

function GroupRow({
  candidate,
  ...props
}: Omit<CarryRowHandlers, "items"> & { readonly candidate: CarryCandidate }) {
  const disabled = props.busy || props.actionsDisabled;
  return (
    <CandidateRow
      candidate={candidate}
      value={destinationChoice(candidate, props.choices)}
      pauseReason={props.pauseReasons[candidate.stableId] ?? ""}
      pauseReasonsChecked={props.pauseReasonsChecked}
      disabled={disabled}
      selectable={awaitsDestinationRow(candidate)}
      selected={props.selectedIds.has(candidate.stableId)}
      onToggleSelected={() => {
        props.onToggleSelected(candidate.stableId);
      }}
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
  );
}

function CarryCandidateList({ listRef, candidates, ...props }: CarryPendingProps): JSX.Element {
  const t = useTranslations("guided");
  const verdictRows = candidates.filter((candidate) => candidate.source === PRIOR_PLAN_SOURCE);
  const carryRows = candidates.filter((candidate) => candidate.source !== PRIOR_PLAN_SOURCE);
  return (
    <>
      {verdictRows.length > 0 && (
        <CarryCandidateGroup
          {...props}
          items={verdictRows}
          heading={t("carry.verdictGroupTitle")}
          listLabel={t("carry.verdictListLabel")}
        />
      )}
      {carryRows.length > 0 && (
        <CarryCandidateGroup
          {...props}
          items={carryRows}
          heading={t("carry.destinationGroupTitle")}
          listLabel={t("carry.listLabel")}
          listRef={listRef}
        />
      )}
    </>
  );
}

function CarryPending(props: CarryPendingProps): JSX.Element {
  return (
    <>
      <CarryActionBar
        tally={props.tally}
        pendingCount={props.pendingCount}
        selectionCount={props.selectionCount}
        allMarkableSelected={props.allMarkableSelected}
        busy={props.busy}
        actionsDisabled={props.actionsDisabled}
        applyRef={props.applyRef}
        onSelectAllRows={props.onSelectAllRows}
        onChooseForSelected={props.onChooseForSelected}
        onApply={() => void props.onApplyClick()}
      />
      <CarryCandidateList {...props} />
    </>
  );
}

// Keep this temporary notice below the rows so they stay in place when it disappears.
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
      <CarryBody
        {...props}
        historyIncomplete={historyIncomplete}
        applyRef={applyRef}
        listRef={listRef}
        onApplyClick={apply}
      />
      <CarriedItemsList items={props.carriedItems} summaryRef={summaryRef} />
      <HistoryStatus incomplete={historyIncomplete && !historyFailed} />
      <CarryStepFooter
        onContinue={props.onContinue}
        primary={candidates.length === 0 && !historyIncomplete}
      />
    </section>
  );
}
