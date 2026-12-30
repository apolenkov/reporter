"use client";

import { createContext, use } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";

/** The dates of the weeks on screen, for a window that is opened from them. */
export const PhoneWeekPeriods = createContext<StatusOverviewModel["periods"] | null>(null);

export function useWeekSubtitle(week: "current" | "next"): string {
  const tc = useTranslations("common");
  const periods = use(PhoneWeekPeriods);
  const label = week === "current" ? tc("weekTabs.current") : tc("weekTabs.next");
  const dates = periods?.[week === "current" ? "currentWeek" : "nextWeek"];
  return dates ? `${label} · ${dates}` : label;
}
