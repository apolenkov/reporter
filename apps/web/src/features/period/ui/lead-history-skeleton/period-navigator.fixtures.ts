import "@testing-library/jest-dom/vitest";

import { screen } from "@testing-library/react";

import type { ReportPeriod } from "../../../report-sections";

const CURRENT_PERIOD: ReportPeriod = {
  id: "2026-W17",
  periodStart: new Date("2026-04-21T00:00:00.000Z"),
  sourceSectionId: "sec-W17",
  weekLabel: "Week 17",
  dateRange: "Apr 21–27, 2026",
  isCurrent: true,
  isSubmitted: false,
};

export const PERIODS: ReportPeriod[] = [
  CURRENT_PERIOD,
  {
    id: "2026-W16",
    periodStart: new Date("2026-04-14T00:00:00.000Z"),
    sourceSectionId: "sec-W16",
    weekLabel: "Week 16",
    dateRange: "Apr 14–20, 2026",
    isCurrent: false,
    isSubmitted: true,
  },
  {
    id: "2026-W15",
    periodStart: new Date("2026-04-07T00:00:00.000Z"),
    sourceSectionId: "sec-W15",
    weekLabel: "Week 15",
    dateRange: "Apr 7–13, 2026",
    isCurrent: false,
    isSubmitted: true,
    archived: true,
  },
];

export const SCHEDULED_PERIODS: ReportPeriod[] = [
  CURRENT_PERIOD,
  {
    id: "2026-W18",
    periodStart: new Date("2026-04-28T00:00:00.000Z"),
    weekLabel: "Week 18",
    dateRange: "Apr 28–May 4, 2026",
    isCurrent: false,
    periodState: "scheduled",
  },
  ...PERIODS.slice(1),
];

export function getTrigger(): HTMLElement {
  return screen.getByRole("combobox", { name: /select reporting period/i });
}
