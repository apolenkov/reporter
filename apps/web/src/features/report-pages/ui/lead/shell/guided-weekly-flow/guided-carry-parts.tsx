"use client";

import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage/stage-label";
import { WeekRecordRow } from "../../../../../../shared/ui/layout/week-record-row";
import { RowActions } from "../../../../../../shared/ui/row-actions/row-actions";
import { VerdictRail } from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import {
  CARRY_CONTROL,
  CARRY_ROW,
  CARRY_ROW_RECORD,
  RowMark,
} from "./carry-batch/guided-carry-row-mark";
import type { AnswerRow } from "./carry-batch/use-carry-answers";
import { type CarryCandidate, carryControl } from "./guided-weekly-model";

const STATUS_KEY = {
  in_progress: "inProgress",
  paused: "paused",
  postponed: "postponed",
  planned: "planned",
  done: "done",
} as const;

function statusDisplayLabel(
  status: CarryCandidate["workflowStatus"],
  t: AppTranslator<"common">,
): string {
  return t(`progress.${STATUS_KEY[status]}`);
}

// A separator stays with the last word of its fact, even on a narrow line.
// A phone names the unit and the week; the rest is in the record itself.
function FactPart(props: { readonly value: string; readonly wide?: boolean }): JSX.Element {
  const { value, wide = false } = props;
  return (
    <span className={`min-w-0 wrap-anywhere ${wide ? "max-md:hidden" : ""}`}>
      <span>{value}</span>
      {"\u00A0·"}
    </span>
  );
}

function CandidateFacts({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const t = useTranslations("common");
  const locale = useAppLocale();
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs max-md:gap-1 text-[var(--color-muted-foreground)]">
      <FactPart value={candidate.unitName} />
      <FactPart wide value={statusDisplayLabel(candidate.workflowStatus, t)} />
      {candidate.stageNames.length > 0 && (
        <FactPart wide value={stageDisplayList(candidate.stageNames, locale)} />
      )}
      <span className="min-w-0">{candidate.periodLabel}</span>
    </p>
  );
}

function CandidateDetails({ candidate }: { readonly candidate: CarryCandidate }): JSX.Element {
  const tg = useTranslations("guided");
  return (
    <div className="min-w-0 flex-1 space-y-2 max-md:space-y-0.5">
      <p className="break-words text-sm text-[var(--color-foreground)]">{candidate.text}</p>
      <CandidateFacts candidate={candidate} />
      {candidate.pausedReason ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {tg("carry.pauseReason", { reason: candidate.pausedReason })}
        </p>
      ) : null}
      {candidate.carryDisabledReason ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {candidate.carryDisabledReason}
        </p>
      ) : null}
    </div>
  );
}

interface CandidateProps {
  readonly candidate: CarryCandidate;
  readonly disabled: boolean;
  readonly selected: boolean;
  readonly onToggleSelected: () => void;
  readonly onAnswer: AnswerRow;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}

// The full form takes a work whose stage is no longer the lead's.
function OpenWorkAction({
  candidate,
  openWorkItem,
  disabled,
  onOpenWork,
}: Pick<CandidateProps, "candidate" | "disabled" | "onOpenWork"> & {
  readonly openWorkItem: OpenWorkRegisterItem;
}) {
  const { label } = openWorkItem.action;
  return (
    <RowActions
      name={candidate.text}
      primaryAction={{
        variant: "outline",
        label,
        ariaLabel: `${label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`,
        disabled,
        onClick: () => {
          onOpenWork(openWorkItem);
        },
      }}
    />
  );
}

function CandidateControl(props: CandidateProps): JSX.Element | null {
  const { candidate, disabled, onAnswer, onOpenWork } = props;
  const { openWorkItem } = candidate;
  const control = carryControl(candidate);
  if (control === "none") return null;
  if (control === "form" && openWorkItem)
    return <OpenWorkAction {...{ candidate, openWorkItem, disabled, onOpenWork }} />;
  return (
    <VerdictRail
      compact
      item={candidate.subject}
      disabled={disabled}
      onVerdict={(_, verdict, reason) => onAnswer(candidate, verdict, reason)}
      onDecided={() => undefined}
    />
  );
}

export function CandidateRow(props: CandidateProps): JSX.Element {
  const { candidate } = props;
  const actions =
    carryControl(candidate) === "none" ? null : (
      <div className={CARRY_CONTROL}>
        <CandidateControl {...props} />
      </div>
    );
  return (
    <li data-carry-row={candidate.stableId} data-overview-item-preview="" className={CARRY_ROW}>
      <WeekRecordRow actions={actions}>
        <div className={CARRY_ROW_RECORD}>
          {candidate.batchEligible && (
            <RowMark
              text={candidate.text}
              selected={props.selected}
              disabled={props.disabled}
              onToggle={props.onToggleSelected}
            />
          )}
          <CandidateDetails candidate={candidate} />
        </div>
      </WeekRecordRow>
    </li>
  );
}
