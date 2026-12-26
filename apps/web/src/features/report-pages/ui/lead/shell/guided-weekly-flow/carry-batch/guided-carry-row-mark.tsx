"use client";

import { Checkbox } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";

/**
 * The mark box sits at the row's start: the lead sees at once which rows the
 * shared decision will take. Rows whose destination is already fixed carry no mark.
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
