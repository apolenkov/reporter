"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import type { CarryDestination, CarryTally } from "../guided-weekly-model";

// Zeros say nothing: the tally shows once a choice waits to be applied.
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
      }).replaceAll(" · ", "\u00A0· ")}
    </p>
  );
}

export function CarryWarning(): JSX.Element {
  const t = useTranslations("guided");
  return (
    <span className="text-compact text-[var(--color-muted-foreground)]">{t("carry.warning")}</span>
  );
}

interface CarryActionBarProps {
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly selectionCount: number;
  readonly allMarkableSelected: boolean;
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly applyRef: RefObject<HTMLButtonElement | null>;
  readonly onSelectAllRows: (mark: boolean) => void;
  readonly onChooseForSelected: (destination: CarryDestination) => void;
  readonly onApply: () => void;
}

// The marked-row count stays on the bar even at zero: the row it sits in never
// shifts, and the actions keep one place between presses.
function MarkedCount({ count }: { readonly count: number }): JSX.Element {
  const t = useTranslations("guided");
  return (
    <span
      role="status"
      data-testid="guided-marked-count"
      className="text-sm text-[var(--color-muted-foreground)]"
    >
      {t("carry.markedCount", { count })}
    </span>
  );
}

// The number beside Apply says the choices wait here; nothing moves yet.
function PendingCount({ count }: { readonly count: number }): JSX.Element | null {
  const t = useTranslations("guided");
  if (count === 0) return null;
  return (
    <span
      data-testid="guided-apply-count"
      className="text-sm font-semibold text-[var(--color-muted-foreground)]"
    >
      {t("carry.pendingCount", { count })}
    </span>
  );
}

function SelectAllMark({
  allMarkableSelected,
  disabled,
  onSelectAllRows,
}: Pick<CarryActionBarProps, "allMarkableSelected" | "onSelectAllRows"> & {
  readonly disabled: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <label className="inline-flex min-h-[var(--touch-target-min)] cursor-pointer items-center gap-2 text-sm text-[var(--color-foreground)] focus-within:rounded-[var(--radius-sm)] focus-within:ring-2 focus-within:ring-[var(--color-ring)]">
      <Checkbox
        checked={allMarkableSelected}
        disabled={disabled}
        onChange={(event) => {
          onSelectAllRows(event.target.checked);
        }}
      />
      {t("carry.selectAll")}
    </label>
  );
}

const MARKED_DECISIONS: readonly {
  readonly value: CarryDestination;
  readonly labelKey:
    "carry.destinationThisWeek" | "carry.destinationNextWeek" | "carry.destinationPause";
}[] = [
  { value: "current", labelKey: "carry.destinationThisWeek" },
  { value: "next", labelKey: "carry.destinationNextWeek" },
  { value: "pause", labelKey: "carry.destinationPause" },
];

const CARRY_BUTTON = {
  type: "button",
  size: "sm",
  className: "max-sm:w-full max-sm:px-2 max-sm:whitespace-normal",
} as const;

// One decision answering every marked row at once; inert until a row is marked.
function MarkedDecisions({
  disabled,
  onChooseForSelected,
}: Pick<CarryActionBarProps, "onChooseForSelected"> & {
  readonly disabled: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div
      role="group"
      aria-label={t("carry.decisionForMarked")}
      className="flex flex-wrap items-center gap-2 max-sm:contents"
    >
      {MARKED_DECISIONS.map((option) => (
        <Button
          key={option.value}
          variant="outline"
          {...CARRY_BUTTON}
          disabled={disabled}
          onClick={() => {
            onChooseForSelected(option.value);
          }}
        >
          {t(option.labelKey)}
        </Button>
      ))}
    </div>
  );
}

function CarryActionButtons({ applyRef, ...props }: CarryActionBarProps): JSX.Element {
  const t = useTranslations("guided");
  const disabled = props.busy || props.actionsDisabled;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SelectAllMark
        allMarkableSelected={props.allMarkableSelected}
        disabled={disabled}
        onSelectAllRows={props.onSelectAllRows}
      />
      <MarkedCount count={props.selectionCount} />
      <div className="flex flex-wrap items-center gap-2 max-sm:grid max-sm:w-full max-sm:grid-cols-2 max-sm:items-stretch">
        <MarkedDecisions
          disabled={disabled || props.selectionCount === 0}
          onChooseForSelected={props.onChooseForSelected}
        />
        <Button
          ref={applyRef}
          {...CARRY_BUTTON}
          disabled={disabled || props.pendingCount === 0}
          onClick={props.onApply}
        >
          {t("carry.apply")}
        </Button>
      </div>
      <PendingCount count={props.pendingCount} />
    </div>
  );
}

/** The one action row of Step 1: marks, shared decisions, apply, and the tally. */
export function CarryActionBar(props: CarryActionBarProps): JSX.Element {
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
