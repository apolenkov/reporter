"use client";

import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage/stage-label";
import { ChoiceMenu } from "../../../../../../shared/ui/forms/choice-menu";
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

// A separator stays with the last word of its fact, even on a narrow line.
function FactPart({ value }: { readonly value: string }): JSX.Element {
  return (
    <span className="min-w-0 wrap-anywhere">
      <span>{value}</span>
      {"\u00A0·"}
    </span>
  );
}

function CandidateFacts({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const t = useTranslations("common");
  const locale = useAppLocale();
  return (
    <p className="flex flex-wrap items-center gap-1 text-xs text-[var(--color-muted-foreground)]">
      <FactPart value={candidate.unitName} />
      <FactPart value={statusDisplayLabel(candidate.workflowStatus, t)} />
      {candidate.stageNames.length > 0 && (
        <FactPart value={stageDisplayList(candidate.stageNames, locale)} />
      )}
      <span className="text-nowrap">{candidate.periodLabel}</span>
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

interface DestinationSwitchProps {
  readonly candidate: CarryCandidate;
  readonly value: CarryDestination | null;
  readonly disabled: boolean;
  readonly onChange: (destination: CarryDestination) => void;
  /** Opens the full form: drop the work, or change its product and stages. */
  readonly onOther: (() => void) | undefined;
}

function DestinationSwitch(props: DestinationSwitchProps): JSX.Element {
  const { candidate, onOther } = props;
  const t = useTranslations("guided");
  const options: { value: CarryDestination | "other"; label: string }[] = DESTINATIONS.map(
    (option) => ({ value: option.value, label: t(option.labelKey) }),
  );
  if (onOther) options.push({ value: "other", label: t("carry.destinationOther") });
  return (
    <ChoiceMenu
      label={t("carry.destinationGroup", { text: candidate.text })}
      placeholder={t("carry.choose")}
      options={options}
      value={props.value}
      disabled={props.disabled}
      describedBy={candidate.carryDisabledReason ? `carry-reason-${candidate.stableId}` : undefined}
      onChoose={(chosen) => {
        if (chosen === "other") onOther?.();
        else props.onChange(chosen);
      }}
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
    <div className="block w-full min-w-0 space-y-2">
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
    <div className="w-full min-w-0 sm:w-64 sm:shrink-0">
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
  // A work that can be carried from here opens the same form from its list.
  if (candidate.source !== "open-work" || !openWorkItem || candidate.batchEligible) return null;
  return (
    <RowActions
      name={candidate.text}
      primaryAction={{
        variant: "outline",
        label: openWorkItem.action.label,
        ariaLabel: `${openWorkItem.action.label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`,
        disabled,
        onClick: () => {
          onOpenWork(openWorkItem);
        },
      }}
    />
  );
}

function openWorkOpener({ candidate, onOpenWork }: CandidateProps): (() => void) | undefined {
  const { openWorkItem } = candidate;
  if (!openWorkItem) return undefined;
  return () => {
    onOpenWork(openWorkItem);
  };
}

function DestinationControl(props: CandidateProps): JSX.Element {
  const { candidate, value, disabled, onOpenWork } = props;
  return (
    <div className="flex w-full min-w-0 flex-col gap-2 sm:w-64 sm:shrink-0">
      {candidate.batchEligible && (
        <DestinationSwitch
          candidate={candidate}
          value={value}
          disabled={disabled}
          onChange={props.onChoose}
          onOther={openWorkOpener(props)}
        />
      )}
      <OpenWorkActions candidate={candidate} disabled={disabled} onOpenWork={onOpenWork} />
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
