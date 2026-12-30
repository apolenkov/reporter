"use client";

import { MS_PER_DAY } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Sheet, SheetTrigger } from "@weeklyreport/ui/components/ui/sheet/sheet";
import { ChevronDown } from "lucide-react";
import { type JSX, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { HeaderPageTitle } from "../../../../../../shared/ui/navigation/header-page-title";
import type { LeadWeekPageHeaderProps } from "../header/lead-week-page-header";
import { plainSpaces } from "../lead-week-dates";
import { PhoneWeekBar, PhoneWeekStatus } from "./phone-week-bar";
import { PhoneWeekSheet } from "./phone-week-sheet";

export interface PhoneWeekHeaderProps extends LeadWeekPageHeaderProps {
  readonly title: string;
  readonly range: string;
  /** The same seven days as digits, so the header holds one line at 160 percent. */
  readonly compactRange: string;
  readonly titleHint: string | undefined;
}

const INTL_LOCALES: Readonly<Record<AppLocale, string>> = { en: "en-US", ru: "ru-RU" };
const LAST_DAY_OFFSET = 6;

/** Match the full week label: the year is implicit for the current reporting year. */
export function formatCompactWeekRange(periodStart: Date, locale: AppLocale, now: Date): string {
  if (Number.isNaN(periodStart.getTime())) return "";
  const end = new Date(periodStart.getTime() + LAST_DAY_OFFSET * MS_PER_DAY);
  const startYear = periodStart.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  const currentYear = now.getUTCFullYear();
  const touchesCurrentYear = startYear === currentYear || endYear === currentYear;
  const showsYear = !touchesCurrentYear;
  const format = new Intl.DateTimeFormat(INTL_LOCALES[locale], {
    day: "numeric",
    month: "numeric",
    timeZone: "UTC",
    ...(showsYear ? { year: "2-digit" } : {}),
  });
  return plainSpaces(`${format.format(periodStart)} – ${format.format(end)}`);
}

function WeekTitle(props: PhoneWeekHeaderProps) {
  const { title, range, compactRange, titleHint } = props;
  return (
    <HeaderPageTitle>
      <h1
        tabIndex={-1}
        data-report-heading=""
        aria-label={title}
        className="phone-week-title min-w-0 focus-visible:outline-none"
      >
        <SheetTrigger asChild>
          <Button
            variant="bare"
            type="button"
            title={titleHint}
            aria-haspopup="dialog"
            className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 text-left text-lg leading-6 font-semibold"
          >
            <span className={compactRange ? "week-range-full" : undefined}>{range || title}</span>
            {compactRange && <span className="week-range-compact min-w-0">{compactRange}</span>}
            <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
          </Button>
        </SheetTrigger>
      </h1>
    </HeaderPageTitle>
  );
}

/** The week stands in the header of the application; the submit bar is pinned to the bottom. */
export function PhoneWeekHeader(props: PhoneWeekHeaderProps): JSX.Element {
  const [open, setOpen] = useState(false);
  // A requested return leaves nothing to press: the state line says it all.
  const { primary, undo, retry, pendingInput, saveStatus, view } = props;
  const inactive = view.isSubmitted || view.viewModel.isReadOnly;
  const noActions = !primary && !undo && !retry && !pendingInput && !saveStatus;
  const idle = view.viewModel.hasPendingReopen || (!primary && inactive) || noActions;
  return (
    <>
      <Sheet modal={false} open={open} onOpenChange={setOpen}>
        <WeekTitle {...props} />
        <PhoneWeekSheet header={props} onOpenChange={setOpen} />
      </Sheet>
      {idle ? <PhoneWeekStatus {...props} /> : <PhoneWeekBar {...props} />}
    </>
  );
}
