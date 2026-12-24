"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { TrendsWindowRange } from "../../model/periods/trends-window";

const RANGES: readonly TrendsWindowRange[] = ["weeks", "year"];

interface ToggleProps {
  readonly value: TrendsWindowRange;
  readonly onChange: (next: TrendsWindowRange) => void;
}

function RangeButton({
  range,
  value,
  onChange,
}: ToggleProps & { readonly range: TrendsWindowRange }) {
  const t = useTranslations("headDashboard");
  return (
    <Button
      type="button"
      size="sm"
      variant={value === range ? "secondary" : "outline"}
      aria-pressed={value === range}
      onClick={() => {
        onChange(range);
      }}
    >
      {range === "year" ? t("trends.windowYear") : t("trends.windowWeeks")}
    </Button>
  );
}

export function TrendsWindowToggle({ value, onChange }: ToggleProps): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <div
      role="group"
      aria-label={t("trends.windowAria")}
      data-print-hide="true"
      className="flex flex-wrap items-center gap-2"
    >
      {RANGES.map((range) => (
        <RangeButton key={range} range={range} value={value} onChange={onChange} />
      ))}
    </div>
  );
}
