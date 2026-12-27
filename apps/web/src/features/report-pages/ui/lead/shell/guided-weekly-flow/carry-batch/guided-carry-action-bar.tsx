"use client";

import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { ChoiceMenu } from "../../../../../../../shared/ui/forms/choice-menu";
import { type PlanVerdict, useVerdictOptions } from "../../../../../../report-sections";

// A shared answer is one press: the answers that ask for a reason stay on the row.
const SHARED_ANSWERS: readonly PlanVerdict[] = ["done", "continue", "next"];

interface CarryActionBarProps {
  readonly selectionCount: number;
  readonly allMarkableSelected: boolean;
  readonly disabled: boolean;
  readonly onSelectAllRows: (mark: boolean) => void;
  readonly onAnswerMarked: (verdict: PlanVerdict) => void;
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

function SelectAllMark({
  allMarkableSelected,
  disabled,
  onSelectAllRows,
}: Pick<CarryActionBarProps, "allMarkableSelected" | "disabled" | "onSelectAllRows">): JSX.Element {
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

// One answer for every marked row at once; inert until a row is marked.
function MarkedAnswer({
  disabled,
  onAnswerMarked,
}: Pick<CarryActionBarProps, "disabled" | "onAnswerMarked">): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="w-full sm:w-64">
      <ChoiceMenu
        label={t("carry.decisionForMarked")}
        placeholder={t("carry.chooseMarked")}
        options={useVerdictOptions(SHARED_ANSWERS)}
        disabled={disabled}
        onChoose={onAnswerMarked}
      />
    </div>
  );
}

/** The one line above the rows: what an answer does, the marks and their shared answer. */
export function CarryActionBar(props: CarryActionBarProps): JSX.Element {
  const { disabled, selectionCount } = props;
  const t = useTranslations("guided");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
      <p className="min-w-0 flex-[1_1_20rem] text-compact text-[var(--color-muted-foreground)]">
        {t("carry.hint")}
      </p>
      <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
        <SelectAllMark {...props} />
        <MarkedCount count={selectionCount} />
        <MarkedAnswer
          disabled={disabled || selectionCount === 0}
          onAnswerMarked={props.onAnswerMarked}
        />
      </div>
    </div>
  );
}
