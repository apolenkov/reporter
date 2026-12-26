"use client";

import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { SegmentedChoice } from "@weeklyreport/ui/components/ui/sheet/segmented-choice";
import { type JSX, useId } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage/stage-label";
import { getPauseReasonError } from "../../../../../../shared/ui/forms/pause-reason-validation";
import { RowActions } from "../../../../../../shared/ui/row-actions/row-actions";
import {
  type StatusOverviewItem,
  type VerdictHandler,
  VerdictRail,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { RowMark } from "./carry-batch/guided-carry-row-mark";
import type { CarryCandidate, CarryDestination } from "./guided-weekly-model";

const STATUS_KEY = {
  in_progress: "inProgress",
  paused: "paused",
  postponed: "postponed",
  planned: "planned",
  done: "done",
} as const;

const DESTINATIONS: readonly {
  readonly value: CarryDestination;
  readonly labelKey:
    "carry.destinationThisWeek" | "carry.destinationNextWeek" | "carry.destinationPause";
}[] = [
  { value: "current", labelKey: "carry.destinationThisWeek" },
  { value: "next", labelKey: "carry.destinationNextWeek" },
  { value: "pause", labelKey: "carry.destinationPause" },
];

function statusDisplayLabel(
  status: CarryCandidate["workflowStatus"],
  t: AppTranslator<"common">,
): string {
  return t(`progress.${STATUS_KEY[status]}`);
}

// One meta fact glued to its leading separator: flex-wrap moves the pair whole,
// so «·» never dangles at a line edge and a date is never split off alone.
function FactPart({ value }: { readonly value: string }): JSX.Element {
  return (
    <span className="whitespace-nowrap">
      · <span className="text-nowrap">{value}</span>
    </span>
  );
}

function CandidateFacts({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const t = useTranslations("common");
  const locale = useAppLocale();
  return (
    // Each separator travels with the value after it, and a date never breaks
    // on its own: wrapped facts move to the next line whole.
    <p className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
      <span className="break-words">{candidate.unitName}</span>
      <FactPart value={statusDisplayLabel(candidate.workflowStatus, t)} />
      {candidate.stageNames.length > 0 && (
        <FactPart value={stageDisplayList(candidate.stageNames, locale)} />
      )}
      <FactPart value={candidate.periodLabel} />
    </p>
  );
}

function CandidateDetails({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const tg = useTranslations("guided");
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="break-words text-sm text-[var(--color-foreground)]">{candidate.text}</p>
      <CandidateFacts candidate={candidate} />
      {candidate.pausedReason ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {tg("carry.pauseReason", { reason: candidate.pausedReason })}
        </p>
      ) : null}
      {candidate.carryDisabledReason ? (
        <p
          id={`carry-reason-${candidate.stableId}`}
          className="break-words text-compact text-[var(--color-muted-foreground)]"
        >
          {candidate.carryDisabledReason}
        </p>
      ) : null}
    </div>
  );
}

function DestinationSwitch({
  candidate,
  value,
  disabled,
  onChange,
}: {
  readonly candidate: CarryCandidate;
  readonly value: CarryDestination | null;
  readonly disabled: boolean;
  readonly onChange: (destination: CarryDestination) => void;
}): JSX.Element {
  const t = useTranslations("guided");
  const options = DESTINATIONS.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
  }));
  return (
    <SegmentedChoice
      label={t("carry.destinationGroup", { text: candidate.text })}
      options={options}
      value={value}
      disabled={disabled}
      describedBy={candidate.carryDisabledReason ? `carry-reason-${candidate.stableId}` : undefined}
      onChange={onChange}
    />
  );
}

interface PauseReasonProps {
  readonly candidate: CarryCandidate;
  readonly value: string;
  // The lead tried to apply: an empty reason is an error now, not a start.
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (reason: string) => void;
}

function PauseReasonInput({
  candidate,
  value,
  disabled,
  errorId,
  onChange,
}: Omit<PauseReasonProps, "checked"> & { readonly errorId: string | undefined }) {
  const t = useTranslations("guided");
  return (
    <label className="block space-y-2">
      <span className="block text-compact text-[var(--color-muted-foreground)]">
        {t("carry.pauseReasonShort")}
      </span>
      <Input
        data-pause-reason={candidate.stableId}
        value={value}
        disabled={disabled}
        required
        placeholder={t("carry.pauseReasonPlaceholder")}
        aria-label={t("carry.pauseReasonInputLabel", { text: candidate.text })}
        aria-invalid={errorId !== undefined}
        aria-describedby={errorId}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}

function PauseReasonField({ checked, ...input }: PauseReasonProps): JSX.Element {
  const locale = useAppLocale();
  const errorId = useId();
  const error =
    input.value.trim() === "" && !checked ? undefined : getPauseReasonError(input.value, locale);
  return (
    <div className="block w-full min-w-0 space-y-2 sm:w-96">
      <PauseReasonInput {...input} errorId={error === undefined ? undefined : errorId} />
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-compact text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </div>
  );
}

interface CandidateProps {
  readonly candidate: CarryCandidate;
  readonly value: CarryDestination | null;
  readonly pauseReason: string;
  readonly pauseReasonsChecked: boolean;
  readonly disabled: boolean;
  // Rows whose destination is still free can be marked for one shared decision.
  readonly selectable: boolean;
  readonly selected: boolean;
  readonly onToggleSelected: () => void;
  readonly onChoose: (destination: CarryDestination) => void;
  readonly onPauseReason: (reason: string) => void;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}

// The verdict rail shares the destination column's width and edge, so both
// button groups sit in one aligned column.
function PriorPlanVerdict({
  item: overviewItem,
  onVerdict,
  onKeptNext,
}: Pick<CandidateProps, "onVerdict" | "onKeptNext"> & { readonly item: StatusOverviewItem }) {
  return (
    <div className="flex w-full min-w-0 sm:w-64 sm:shrink-0 sm:justify-end [&_[role=group]>div]:gap-2">
      <VerdictRail
        compact
        item={overviewItem}
        onVerdict={async (item, verdict, reason) => {
          const failure = await onVerdict(item, verdict, reason);
          if (failure === null && verdict === "next") onKeptNext(item);
          return failure;
        }}
        onDecided={() => undefined}
      />
    </div>
  );
}

// The extra action of a row that comes from the older open work list.
function OpenWorkActions({
  candidate,
  disabled,
  onOpenWork,
}: Pick<CandidateProps, "candidate" | "disabled" | "onOpenWork">) {
  const { openWorkItem } = candidate;
  if (candidate.source !== "open-work" || !openWorkItem) return null;
  return (
    <RowActions
      name={candidate.text}
      items={[
        {
          key: "open-work",
          label: openWorkItem.action.label,
          ariaLabel: `${openWorkItem.action.label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`,
          disabled,
          onSelect: () => {
            onOpenWork(openWorkItem);
          },
        },
      ]}
    />
  );
}

// One fixed-width right-hand column for every row's controls: the buttons of
// different rows line up. Gaps stay at 8 px or more, and the shared segmented
// control is widened to that floor without touching the package.
function DestinationControl(props: CandidateProps): JSX.Element {
  const { candidate, value, disabled } = props;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2 sm:w-64 sm:shrink-0 sm:items-end lg:w-96">
      <div className="flex w-full flex-wrap items-center justify-start gap-2 [&_button]:rounded-md [&_[role=group]]:gap-2 sm:justify-end lg:flex-nowrap lg:[&_[role=group]]:flex-nowrap">
        <DestinationSwitch
          candidate={candidate}
          value={value}
          disabled={disabled || !candidate.batchEligible}
          onChange={props.onChoose}
        />
        <OpenWorkActions candidate={candidate} disabled={disabled} onOpenWork={props.onOpenWork} />
      </div>
      {value === "pause" && (
        <PauseReasonField
          candidate={candidate}
          value={props.pauseReason}
          checked={props.pauseReasonsChecked}
          disabled={disabled}
          onChange={props.onPauseReason}
        />
      )}
    </div>
  );
}

function CandidateControl(props: CandidateProps): JSX.Element {
  const { source, overviewItem } = props.candidate;
  if (source === "prior-plan" && overviewItem) {
    return (
      <PriorPlanVerdict
        item={overviewItem}
        onVerdict={props.onVerdict}
        onKeptNext={props.onKeptNext}
      />
    );
  }
  return <DestinationControl {...props} />;
}

export function CandidateRow(props: CandidateProps): JSX.Element {
  return (
    <li className="border-b border-[var(--color-border-subtle)] px-4 py-3 last:border-b-0">
      <div
        data-overview-item-preview=""
        className="flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3"
      >
        <div className="flex w-full min-w-0 flex-1 items-start gap-3 sm:w-auto">
          {props.selectable && (
            <RowMark
              text={props.candidate.text}
              selected={props.selected}
              disabled={props.disabled}
              onToggle={props.onToggleSelected}
            />
          )}
          <CandidateDetails candidate={props.candidate} />
        </div>
        <CandidateControl {...props} />
      </div>
    </li>
  );
}
