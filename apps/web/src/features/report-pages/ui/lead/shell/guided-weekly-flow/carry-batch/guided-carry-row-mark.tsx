"use client";

import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";

// The same grid holds the toolbar and its skeleton before history arrives.
export const CARRY_BAR =
  "flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] bg-background p-4 max-md:py-1";
export const CARRY_HINT =
  "min-w-0 max-md:sr-only flex-[1_1_20rem] text-compact text-muted-foreground";
export const CARRY_MARKS = "flex flex-wrap items-center gap-2 max-md:w-full max-md:justify-between";
export const CARRY_ANSWER = "carry-answer min-w-0 md:w-64";
// Reserve three wide digits without announcing an invented count.
export const COUNT_RESERVE = 888;

// One row frame for a work and for the placeholder that holds its place.
export const CARRY_ROW =
  "border-b border-[var(--color-border-subtle)] px-4 py-2 last:border-b-0 has-checked:bg-[var(--color-surface-muted)]";
export const CARRY_ROW_RECORD = "flex min-w-0 items-start gap-2";
export const CARRY_CONTROL = "carry-answer w-full min-w-0 @xl/record:w-64";

/**
 * The mark box sits at the row's start: the lead sees at once which rows the
 * shared answer will take. A row that cannot be carried has no mark.
 */
export function RowMark({
  text,
  selected,
  disabled,
  onToggle,
}: {
  readonly text: string;
  readonly selected: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <label className="inline-flex min-h-[var(--touch-target-min)] shrink-0 cursor-pointer items-center rounded-[var(--radius-sm)] focus-within:ring-2 focus-within:ring-[var(--color-ring)]">
      <Checkbox
        checked={selected}
        disabled={disabled}
        aria-label={t("carry.selectRowAria", { text })}
        onChange={onToggle}
      />
    </label>
  );
}
