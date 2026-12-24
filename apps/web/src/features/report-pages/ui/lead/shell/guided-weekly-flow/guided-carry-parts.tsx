"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input } from "@weeklyreport/ui/components/ui/forms/controls";
import { SegmentedChoice } from "@weeklyreport/ui/components/ui/sheet/segmented-choice";
import { type JSX, useId } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage-label";
import { getPauseReasonError } from "../../../../../../shared/ui/forms/pause-reason-validation";
import { RowActions } from "../../../../../../shared/ui/row-actions/row-actions";
import {
  type StatusOverviewItem,
  type VerdictHandler,
  VerdictRail,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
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

function CandidateDetails({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const t = useTranslations("common");
  const tg = useTranslations("guided");
  const locale = useAppLocale();
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="break-words text-sm text-[var(--color-foreground)]">{candidate.text}</p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted-foreground)]">
        <span>{candidate.unitName}</span>
        <span>·</span>
        <span>{statusDisplayLabel(candidate.workflowStatus, t)}</span>
        {candidate.stageNames.length > 0 && (
          <>
            <span>·</span>
            <span>{stageDisplayList(candidate.stageNames, locale)}</span>
          </>
        )}
        <span>·</span>
        <span>{candidate.periodLabel}</span>
      </p>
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

function PauseReasonField({
  candidate,
  value,
  checked,
  disabled,
  onChange,
}: {
  readonly candidate: CarryCandidate;
  readonly value: string;
  // The lead tried to apply: an empty reason is an error now, not a start.
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onChange: (reason: string) => void;
}): JSX.Element {
  const t = useTranslations("guided");
  const locale = useAppLocale();
  const errorId = useId();
  const label = t("carry.pauseReasonInputLabel", { text: candidate.text });
  const error = value.trim() === "" && !checked ? undefined : getPauseReasonError(value, locale);
  return (
    <div className="block w-full min-w-0 space-y-1 sm:w-96">
      <label className="block space-y-1">
        <span className="block text-compact text-[var(--color-muted-foreground)]">
          {t("carry.pauseReasonShort")}
        </span>
        <Input
          data-pause-reason={candidate.stableId}
          value={value}
          disabled={disabled}
          required
          placeholder={t("carry.pauseReasonPlaceholder")}
          aria-label={label}
          aria-invalid={error !== undefined}
          aria-describedby={error === undefined ? undefined : errorId}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
      {error === undefined ? null : (
        <p id={errorId} role="alert" className="text-compact text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </div>
  );
}

function CandidateControl({
  candidate,
  value,
  pauseReason,
  pauseReasonsChecked,
  disabled,
  onChoose,
  onPauseReason,
  onVerdict,
  onKeptNext,
  onOpenWork,
}: {
  readonly candidate: CarryCandidate;
  readonly value: CarryDestination | null;
  readonly pauseReason: string;
  readonly pauseReasonsChecked: boolean;
  readonly disabled: boolean;
  readonly onChoose: (destination: CarryDestination) => void;
  readonly onPauseReason: (reason: string) => void;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}): JSX.Element | null {
  const overviewItem = candidate.overviewItem;
  const openWorkItem = candidate.openWorkItem;
  if (candidate.source === "prior-plan" && overviewItem) {
    return (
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
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:shrink-0 sm:items-end">
      <div className="flex flex-wrap items-center gap-1 [&_button]:rounded-md">
        <DestinationSwitch
          candidate={candidate}
          value={value}
          disabled={disabled || !candidate.batchEligible}
          onChange={onChoose}
        />
        {candidate.source === "open-work" && openWorkItem ? (
          <RowActions
            name={candidate.text}
            items={[
              {
                key: "open-work",
                label: openWorkItem.action.label,
                ariaLabel: `${openWorkItem.action.label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`,
                disabled,
                onSelect: () => onOpenWork(openWorkItem),
              },
            ]}
          />
        ) : null}
      </div>
      {value === "pause" && (
        <PauseReasonField
          candidate={candidate}
          value={pauseReason}
          checked={pauseReasonsChecked}
          disabled={disabled}
          onChange={onPauseReason}
        />
      )}
    </div>
  );
}

export function CandidateRow({
  candidate,
  value,
  pauseReason,
  pauseReasonsChecked,
  disabled,
  onChoose,
  onPauseReason,
  onVerdict,
  onKeptNext,
  onOpenWork,
}: {
  readonly candidate: CarryCandidate;
  readonly value: CarryDestination | null;
  readonly pauseReason: string;
  readonly pauseReasonsChecked: boolean;
  readonly disabled: boolean;
  readonly onChoose: (destination: CarryDestination) => void;
  readonly onPauseReason: (reason: string) => void;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}): JSX.Element {
  return (
    <li className="border-b border-[var(--color-border-subtle)] px-4 py-3 last:border-b-0">
      <div
        data-overview-item-preview=""
        className="flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3"
      >
        <div className="flex w-full min-w-0 flex-1 items-start gap-3 sm:w-auto">
          <CandidateDetails candidate={candidate} />
        </div>
        <CandidateControl
          candidate={candidate}
          value={value}
          pauseReason={pauseReason}
          pauseReasonsChecked={pauseReasonsChecked}
          disabled={disabled}
          onChoose={onChoose}
          onPauseReason={onPauseReason}
          onVerdict={onVerdict}
          onKeptNext={onKeptNext}
          onOpenWork={onOpenWork}
        />
      </div>
    </li>
  );
}

export function CarryStepFooter({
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
