"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import type { CSSProperties } from "react";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import {
  STAGE_CHIP_BOX_HEIGHT,
  STATUS_CONFIG,
} from "../../model/lead-submit-readiness/stage-chip-config";
import type { StageAssignment, StageStatus } from "../../model/status-overview-next-step/types";
import { AssigneeLabel, StageChipContent } from "../stage/stage-chip-parts";

const CHIP_BASE_CLASSES =
  "relative w-full max-lg:min-h-[var(--touch-target-min)] p-2 rounded-lg inline-flex items-center justify-start gap-2 text-left text-xs font-semibold transition-[background-color,border-color,box-shadow,opacity,filter] duration-150 lg:gap-1 lg:px-1.5";
const CHIP_EDITABLE_CLASSES =
  "cursor-pointer hover:opacity-80 hover:saturate-50 hover:shadow-[0_0_0_0.15625rem_var(--card-surface-border)]";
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
function coverageSuffixFor(stage: StageAssignment, t: AppTranslator<"leadOverview">): string {
  if (stage.ownership !== "mine") return "";
  if (stage.status === "at-risk" || stage.status === "blocked") {
    return t("ch.br");
  }
  return stage.status === "on-track" ? t("ch.ss") : "";
}

interface ChipWording {
  readonly t: AppTranslator<"leadOverview">;
  readonly locale: ReturnType<typeof useAppLocale>;
}

function chipTitle(
  stage: StageAssignment,
  coverageSuffix: string,
  { t, locale }: ChipWording,
): string {
  if (stage.ownership === "locked") {
    const assignee = stage.assignee ?? t("ch.ar");
    return `${t("ch.lt", { assignee })} · ${t("ch.ne")}`;
  }
  // Append outside ?? so an explicit tooltip still gets the coverage cue.
  const baseTooltip =
    stage.tooltip ??
    t("ch.tb", {
      name: stageDisplayName(stage.stageName, locale),
      status: statusLabel(stage.status, "screen", locale),
    });
  return `${baseTooltip}${coverageSuffix}`;
}

function chipAccessibleName({
  stage,
  coverageSuffix,
  readOnly,
  t,
  locale,
}: {
  readonly stage: StageAssignment;
  readonly coverageSuffix: string;
  readonly readOnly: boolean;
  readonly t: AppTranslator<"leadOverview">;
  readonly locale: ReturnType<typeof useAppLocale>;
}): string {
  const name = stageDisplayName(stage.stageName, locale);
  const status = statusLabel(stage.status, "screen", locale);
  if (stage.ownership === "locked") {
    const assignee = stage.assignee ?? t("ch.ar");
    return t("ch.la", { name, status, suffix: coverageSuffix, assignee });
  }
  const statusLabelText = t("ch.sl", { name, status, suffix: coverageSuffix });
  if (readOnly) return `${statusLabelText}${t("ch.rs")}`;
  return statusLabelText;
}

interface ChipVisualState extends ChipAffordances {
  readonly effectiveRawStatus: StageStatus;
  readonly coveredByRisk: boolean;
  readonly coverageSuffix: string;
}

// Coverage only applies to own stages; locked chips carry no authoring intent.
function chipVisualState(
  stage: StageAssignment,
  {
    readOnly,
    rawStatus,
  }: { readonly readOnly: boolean; readonly rawStatus: StageStatus | undefined },
  t: AppTranslator<"leadOverview">,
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
    coverageSuffix: coverageSuffixFor(stage, t),
  };
}

interface ChipView {
  readonly stage: StageAssignment;
  readonly visual: ChipVisualState;
  readonly accessibleName: string;
  readonly onClick: () => void;
}

// A function, not a component: the tooltip trigger hands its props to the chip itself.
function renderChip({ stage, visual, accessibleName, onClick }: ChipView) {
  const { isEditable, isEmpty, isLocked, coveredByRisk } = visual;
  const shared = {
    style: chipStyle({ status: stage.status, isEmpty, coveredByRisk }),
    "aria-label": accessibleName,
    "data-coverage": coveredByRisk ? "risk" : undefined,
  };
  const content = <StageChipContent stage={stage} isLocked={isLocked} />;
  if (!isEditable)
    return (
      <div role="img" className={chipClassName({ isEditable, isEmpty, isLocked })} {...shared}>
        {content}
      </div>
    );
  return (
    <Button
      variant="bare"
      type="button"
      data-print-content="true"
      className={chipClassName({ isEditable, isEmpty, isLocked })}
      {...shared}
      onClick={onClick}
    >
      {content}
    </Button>
  );
}

function ChipTooltip({
  stage,
  coverageSuffix,
  readOnly,
}: {
  readonly stage: StageAssignment;
  readonly coverageSuffix: string;
  readonly readOnly: boolean;
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const title = chipTitle(stage, coverageSuffix, { t, locale });
  return (
    <TooltipContent>
      {readOnly && stage.ownership === "mine" ? `${title}${t("ch.rs")}` : title}
    </TooltipContent>
  );
}

// Toggle is on-track ⇄ empty off RAW status. Risk-floored chips still fire
// the click; the sync bridge ignores it and points the lead at Risks.
function toggledStatus(effectiveRawStatus: StageStatus): StageStatus {
  return effectiveRawStatus === "on-track" ? "empty" : "on-track";
}

export function StageChip({
  stage,
  onStatusChange,
  readOnly = false,
  rawStatus,
}: StageChipProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const visual = chipVisualState(stage, { readOnly, rawStatus }, t);
  const wording = { stage, coverageSuffix: visual.coverageSuffix, readOnly };
  const accessibleName = chipAccessibleName({ ...wording, t, locale });
  const onClick = () => {
    if (visual.isEditable)
      onStatusChange?.(stage.stageName, toggledStatus(visual.effectiveRawStatus));
  };
  return (
    <div className="flex w-full min-w-0 flex-col items-stretch gap-1 lg:items-center">
      <Tooltip>
        <TooltipTrigger asChild>
          {renderChip({ stage, visual, accessibleName, onClick })}
        </TooltipTrigger>
        <ChipTooltip {...wording} />
      </Tooltip>
      <span className="block max-w-full truncate self-start px-2 lg:self-auto lg:px-0 lg:text-center">
        <AssigneeLabel stage={stage} />
      </span>
    </div>
  );
}
