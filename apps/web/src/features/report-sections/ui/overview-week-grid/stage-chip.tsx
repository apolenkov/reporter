"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { CSSProperties } from "react";
import type { JSX } from "react";

import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import {
  STAGE_CHIP_BOX_HEIGHT,
  STATUS_CONFIG,
} from "../../model/lead-submit-readiness/stage-chip-config";
import type { StageAssignment, StageStatus } from "../../model/status-overview-next-step/types";
import { AssigneeLabel, StageChipContent } from "../stage/stage-chip-parts";

const CHIP_BASE_CLASSES =
  "relative w-full max-lg:min-h-[var(--touch-target-min)] p-2 rounded-lg inline-flex items-center justify-start gap-2 text-left text-xs font-semibold transition-[background-color,border-color,box-shadow,opacity,filter] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-1 lg:gap-1 lg:px-1.5";
const CHIP_EDITABLE_CLASSES =
  "cursor-pointer hover:opacity-80 hover:saturate-50 hover:shadow-[0_0_0_2.5px_var(--card-surface-border)]";
const CHIP_EMPTY_CLASSES =
  "cursor-pointer border-dashed animate-[sdlc-pulse_3s_infinite] motion-reduce:animate-none hover:animate-none hover:shadow-[var(--shadow-stage-empty-hover)]";
const CHIP_LOCKED_CLASSES = "cursor-not-allowed";

interface StageChipProps {
  readonly stage: StageAssignment;
  readonly onStatusChange?: ((stageName: string, newStatus: StageStatus) => void) | undefined;
  readonly readOnly?: boolean | undefined;
  // Pre-floor status: distinguishes explicit set vs own-risk floor; click toggles raw.
  // Defaults to floored status for read-only/head paths that pass none.
  readonly rawStatus?: StageStatus | undefined;
}

interface ChipAffordances {
  readonly isEditable: boolean;
  readonly isEmpty: boolean;
  readonly isLocked: boolean;
}

function chipClassName({ isEditable, isEmpty, isLocked }: ChipAffordances): string {
  return [
    CHIP_BASE_CLASSES,
    isEditable && !isEmpty ? CHIP_EDITABLE_CLASSES : "",
    isEmpty ? CHIP_EMPTY_CLASSES : "",
    isLocked ? CHIP_LOCKED_CLASSES : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// Own-risk floor = dashed sketch of the same hue; explicit set = solid.
function chipBorderStyle(isEmpty: boolean, coveredByRisk: boolean, borderColor: string): string {
  if (isEmpty) return `1.5px dashed var(--color-brand-accent)`;
  return coveredByRisk ? `1.5px dashed ${borderColor}` : `1.5px solid ${borderColor}`;
}

function chipStyle({
  status,
  isEmpty,
  coveredByRisk,
}: {
  readonly status: StageStatus;
  readonly isEmpty: boolean;
  readonly coveredByRisk: boolean;
}): CSSProperties {
  const config = STATUS_CONFIG[status];
  return {
    height: STAGE_CHIP_BOX_HEIGHT,
    background: config.bg,
    color: config.text,
    border: chipBorderStyle(isEmpty, coveredByRisk, config.border),
  };
}

// Suffix uses displayed status on own chips: at-risk/blocked → "by risk",
// on-track → "status set". Foreign/locked chips carry no authoring intent.
function coverageSuffixFor(stage: StageAssignment): string {
  if (stage.ownership !== "mine") return "";
  if (stage.status === "at-risk" || stage.status === "blocked") {
    return " by risk";
  }
  return stage.status === "on-track" ? " — status set" : "";
}

function chipTitle(stage: StageAssignment, coverageSuffix: string): string {
  if (stage.ownership === "locked") {
    return [
      `Locked — owned by ${stage.assignee ?? "another reporter"}`,
      "You don't have edit permissions",
    ].join(" · ");
  }
  // Append outside ?? so an explicit tooltip still gets the coverage cue.
  const baseTooltip =
    stage.tooltip ?? `${stage.stageName} · ${statusLabel(stage.status, "screen")}`;
  return `${baseTooltip}${coverageSuffix}`;
}

function chipAccessibleName(
  stage: StageAssignment,
  coverageSuffix: string,
  readOnly: boolean,
): string {
  const status = `${stage.stageName}: ${statusLabel(stage.status, "screen")}${coverageSuffix}`;
  if (stage.ownership === "locked") {
    return `${status} — locked; owned by ${stage.assignee ?? "another reporter"}. You don't have edit permissions`;
  }
  if (readOnly) return `${status} — read-only status view`;
  return status;
}

interface ChipVisualState extends ChipAffordances {
  readonly effectiveRawStatus: StageStatus;
  readonly coveredByRisk: boolean;
  readonly coverageSuffix: string;
}

// Coverage only applies to own stages; locked chips carry no authoring intent.
function chipVisualState(
  stage: StageAssignment,
  readOnly: boolean,
  rawStatus: StageStatus | undefined,
): ChipVisualState {
  const isEditable = stage.ownership === "mine" && !readOnly;
  const effectiveRawStatus = rawStatus ?? stage.status;
  return {
    isEditable,
    isLocked: stage.ownership === "locked",
    isEmpty: stage.status === "empty" && isEditable,
    effectiveRawStatus,
    coveredByRisk:
      stage.ownership === "mine" &&
      effectiveRawStatus === "empty" &&
      stage.coveredByOwnRisk === true,
    coverageSuffix: coverageSuffixFor(stage),
  };
}

export function StageChip({
  stage,
  onStatusChange,
  readOnly = false,
  rawStatus,
}: StageChipProps): JSX.Element {
  const { isEditable, isEmpty, isLocked, effectiveRawStatus, coveredByRisk, coverageSuffix } =
    chipVisualState(stage, readOnly, rawStatus);
  const accessibleName = chipAccessibleName(stage, coverageSuffix, readOnly);
  const chip = isEditable ? (
    <button
      type="button"
      className={chipClassName({ isEditable, isEmpty, isLocked })}
      style={chipStyle({
        status: stage.status,
        isEmpty,
        coveredByRisk,
      })}
      aria-label={accessibleName}
      data-coverage={coveredByRisk ? "risk" : undefined}
      onClick={handleChipClick}
    >
      <StageChipContent stage={stage} isLocked={isLocked} />
    </button>
  ) : (
    <div
      role="img"
      className={chipClassName({ isEditable, isEmpty, isLocked })}
      style={chipStyle({
        status: stage.status,
        isEmpty,
        coveredByRisk,
      })}
      aria-label={accessibleName}
      data-coverage={coveredByRisk ? "risk" : undefined}
    >
      <StageChipContent stage={stage} isLocked={isLocked} />
    </div>
  );

  // Toggle is on-track ⇄ empty off RAW status. Risk-floored chips still fire
  // the click; the sync bridge ignores it and points the lead at Risks.
  function handleChipClick() {
    if (!isEditable) return;
    const next: StageStatus = effectiveRawStatus === "on-track" ? "empty" : "on-track";
    onStatusChange?.(stage.stageName, next);
  }

  return (
    <div className="flex w-full min-w-0 flex-col items-stretch gap-1 lg:items-center">
      <Tooltip>
        <TooltipTrigger asChild>{chip}</TooltipTrigger>
        <TooltipContent>
          {readOnly && stage.ownership === "mine"
            ? `${chipTitle(stage, coverageSuffix)} — read-only status view`
            : chipTitle(stage, coverageSuffix)}
        </TooltipContent>
      </Tooltip>

      <span className="block max-w-full truncate self-start px-2 lg:self-auto lg:px-0 lg:text-center">
        <AssigneeLabel stage={stage} />
      </span>
    </div>
  );
}
