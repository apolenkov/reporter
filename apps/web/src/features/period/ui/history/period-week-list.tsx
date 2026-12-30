"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportPeriod } from "../../../report-sections";
import { usePeriodNavigator } from "../../model/use-lead-form-fill-from/use-period-navigator";
import {
  type PeriodOption,
  PeriodOptionContent,
} from "../lead-history-skeleton/period-listbox-panel";

interface PeriodWeekListProps {
  readonly periods: readonly ReportPeriod[];
  readonly leadSubmittedAt: Date | string | null;
  /** The list closes its own sheet; the page then opens the chosen week. */
  readonly onChosen: () => void;
}

interface WeekLineProps {
  readonly option: PeriodOption;
  readonly selected: boolean;
  readonly onChoose: (selected: boolean) => void;
}

function WeekLine({ option, selected, onChoose }: WeekLineProps) {
  return (
    <li>
      <Button
        variant="bare"
        type="button"
        aria-current={selected ? "page" : undefined}
        onClick={() => {
          onChoose(selected);
        }}
        className={`flex min-h-11 w-full min-w-0 items-center gap-2 text-left text-sm ${
          selected ? "font-semibold text-brand-accent" : ""
        }`}
      >
        <PeriodOptionContent option={option} isSelected={selected} />
      </Button>
    </li>
  );
}

/** Every week as a line of its own: a phone picks one with a single press. */
export function PeriodWeekList(props: PeriodWeekListProps): JSX.Element {
  const { periods, leadSubmittedAt, onChosen } = props;
  const t = useTranslations("leadPeriod");
  const { selection } = usePeriodNavigator({
    periods,
    currentPeriodId: undefined,
    urlBuilder: undefined,
    selectedSubmitted: leadSubmittedAt !== null,
  });
  return (
    <ul aria-label={t("nav.listboxLabel")} className="min-w-0">
      {selection.options.map((option) => (
        <WeekLine
          key={option.id}
          option={option}
          selected={option.id === selection.selectedPeriod?.id}
          onChoose={(selected) => {
            onChosen();
            if (!selected) selection.goTo(option.id);
          }}
        />
      ))}
    </ul>
  );
}
