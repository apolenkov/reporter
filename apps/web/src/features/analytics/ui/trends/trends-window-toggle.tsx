"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { TrendsWindowRange } from "../../model/periods/trends-window";

const RANGES: readonly TrendsWindowRange[] = ["weeks", "year"];

export function TrendsWindowToggle({
  value,
  onChange,
}: {
  readonly value: TrendsWindowRange;
  readonly onChange: (next: TrendsWindowRange) => void;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <div
      role="group"
      aria-label={t("trends.windowAria")}
      data-print-hide="true"
      className="flex flex-wrap items-center gap-2"
    >
      {RANGES.map((range) => (
        <Button
          key={range}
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
      ))}
    </div>
  );
}
