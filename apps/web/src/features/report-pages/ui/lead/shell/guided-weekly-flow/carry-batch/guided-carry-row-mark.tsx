"use client";

import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";

// One row frame for a work and for the placeholder that holds its place.
export const CARRY_ROW = "border-b border-[var(--color-border-subtle)] px-4 py-3 last:border-b-0";
export const CARRY_ROW_LINE =
  "flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3";
export const CARRY_ROW_RECORD = "flex w-full min-w-0 flex-1 items-start gap-3 sm:w-auto";
export const CARRY_CONTROL = "w-full min-w-0 sm:w-64 sm:shrink-0";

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
