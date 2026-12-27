"use client";

import {
  formatOrganizationDate,
  formatOrganizationMoment,
  MS_PER_DAY,
  MS_PER_MINUTE,
} from "@weeklyreport/shared";
import { type JSX, useEffect, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";

export function formatLeadDeadlineCopy({
  deadline,
  timeZone,
  locale,
  now,
}: {
  readonly deadline: Date;
  readonly timeZone: string;
  readonly locale: AppLocale;
  readonly now: Date;
}): string {
  const t = createTranslatorFor(locale, "leadHeader");
  if (deadline.getTime() <= now.getTime()) {
    return t("status.deadlinePast", { date: formatOrganizationDate(deadline, timeZone, locale) });
  }
  const days = Math.floor((deadline.getTime() - now.getTime()) / MS_PER_DAY);
  const remaining =
    days > 0 ? t("status.remainingDays", { count: days }) : t("status.remainingLessThanDay");
  return t("status.deadline", {
    deadline: formatOrganizationMoment(deadline, timeZone, locale),
    remaining,
  });
}

export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, MS_PER_MINUTE);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

export function LeadReportDeadlineLine({
  deadline,
  timeZone,
}: {
  readonly deadline: Date;
  readonly timeZone: string;
}): JSX.Element {
  const locale = useAppLocale();
  const now = useMinuteClock();
  return (
    <p className="text-sm text-[var(--color-muted-foreground)]" data-testid="lead-report-deadline">
      {formatLeadDeadlineCopy({ deadline, timeZone, locale, now })}
    </p>
  );
}
