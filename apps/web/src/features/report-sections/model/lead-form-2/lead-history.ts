// Maps API history entries to HistoryEntry for LeadHistoryList. Date labels
// include the year and use an en dash so periods stay unambiguous at year edges.

import type {
  CompiledHistoryEntry,
  MyHistoryEntry,
  RecordOmissionSummary,
  RetainedDraftCounts,
} from "@weeklyreport/shared";
import {
  formatOrganizationDate,
  formatOrganizationMomentWithYear,
  MS_PER_DAY,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import {
  formatPeriodRangeWithYear,
  formatRelativePast,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";

// History rows use a presentation-only submission state; API payload types stay
// owned by @weeklyreport/shared.
type HistorySubmissionState = "submitted" | "not-submitted" | "unavailable";

export interface HistoryEntry {
  id: string;
  periodId: string;
  href?: string | undefined;
  weekLabel: string;
  dateRange: string;
  status: "submitted" | "draft" | "published" | "reopened" | "archived";
  archived?: boolean | undefined;
  // The period is live again; publishedAt names the last publication.
  reopened?: boolean | undefined;
  submissionState: HistorySubmissionState;
  submittedAt: string | null;
  submittedAtTitle?: string | null | undefined;
  publishedAt?: string | null | undefined;
  publishedAtTitle?: string | null | undefined;
  createdAt: string | null;
  createdAtTitle?: string | null | undefined;
  lastEditAt: string | null;
  lastEditAtTitle?: string | null | undefined;
  trafficLights: { green: number; yellow: number; red: number; empty: number };
  // Products marked red or yellow without a risk; part of no status count.
  markedWithoutRiskCount?: number | undefined;
  itemCount: number;
  riskCount: number;
  decisionCount: number;
  priorityCount: number;
  productCount?: number | undefined;
  // What the publication left out, frozen with it.
  publishedOmissions?: RecordOmissionSummary | undefined;
  // Unfinished records the own source section still keeps, for its author.
  retainedDrafts?: RetainedDraftCounts | undefined;
}

function formatHistoryTimestamp(
  value: Date | null | undefined,
  now: Date,
  locale: AppLocale,
  timeZone: string,
): string | null {
  if (value == null) return null;
  // The last day reads as "2 hours ago"; an older moment names its organization day.
  return now.getTime() - value.getTime() < MS_PER_DAY
    ? formatRelativePast(value, { now, timeZone, variant: "long", locale })
    : formatOrganizationDate(value, timeZone, locale);
}

// The hint on a history date: the exact moment with its zone.
function formatHistoryTitle(
  value: Date | null | undefined,
  now: Date,
  locale: AppLocale,
  timeZone: string,
): string | null {
  return value == null ? null : formatOrganizationMomentWithYear(value, timeZone, locale, now);
}

function historySubmissionState(
  submitted: boolean,
  sectionStatus: MyHistoryEntry["sectionStatus"],
): HistorySubmissionState {
  if (submitted) return "submitted";
  if (sectionStatus === "draft") return "not-submitted";
  return "unavailable";
}

function compiledHistoryStatus(
  archived: boolean | undefined,
  reopened: boolean | undefined,
): "archived" | "reopened" | "published" {
  if (archived) return "archived";
  if (reopened) return "reopened";
  return "published";
}

export function mapHistoryEntries(
  api: readonly MyHistoryEntry[],
  now: Date = new Date(),
  locale: AppLocale = "en",
  timeZone = "UTC",
): readonly HistoryEntry[] {
  return api.map((e) => ({
    id: e.sectionId,
    // API has no separate periodId; report id routes the read-only history page.
    periodId: e.reportId,
    weekLabel: formatWeekLabel(e.periodStart, locale),
    dateRange: formatPeriodRangeWithYear(e.periodStart, e.periodEnd, locale),
    // A reopened period's draft section reads "Reopened", as in compiled history.
    status: e.reopened && e.sectionStatus === "draft" ? "reopened" : e.sectionStatus,
    archived: e.archived ?? false,
    reopened: e.reopened,
    submissionState: historySubmissionState(e.submittedAt !== null, e.sectionStatus),
    submittedAt: formatHistoryTimestamp(e.submittedAt, now, locale, timeZone),
    submittedAtTitle: formatHistoryTitle(e.submittedAt, now, locale, timeZone),
    publishedAt: formatHistoryTimestamp(e.publishedAt, now, locale, timeZone),
    publishedAtTitle: formatHistoryTitle(e.publishedAt, now, locale, timeZone),
    createdAt: formatHistoryTimestamp(e.createdAt, now, locale, timeZone),
    createdAtTitle: formatHistoryTitle(e.createdAt, now, locale, timeZone),
    lastEditAt: formatHistoryTimestamp(e.lastEditAt ?? e.updatedAt, now, locale, timeZone),
    lastEditAtTitle: formatHistoryTitle(e.lastEditAt ?? e.updatedAt, now, locale, timeZone),
    trafficLights: e.trafficLights ?? { green: 0, yellow: 0, red: 0, empty: 0 },
    markedWithoutRiskCount: e.markedWithoutRiskCount,
    itemCount: e.itemCount ?? 0,
    riskCount: e.riskCount ?? 0,
    decisionCount: e.decisionCount ?? 0,
    priorityCount: e.priorityCount ?? 0,
    productCount: e.productCount,
    publishedOmissions: e.publishedOmissions,
    retainedDrafts: e.retainedDrafts,
  }));
}

export function mapCompiledHistoryEntries(
  api: readonly CompiledHistoryEntry[],
  now: Date = new Date(),
  locale: AppLocale = "en",
  timeZone = "UTC",
): readonly HistoryEntry[] {
  return api.map((e) => ({
    id: e.reportId,
    periodId: e.reportId,
    href: `/reports/${encodeURIComponent(e.reportId)}`,
    weekLabel: formatWeekLabel(e.periodStart, locale),
    dateRange: formatPeriodRangeWithYear(e.periodStart, e.periodEnd, locale),
    status: compiledHistoryStatus(e.archived, e.reopened),
    archived: e.archived,
    reopened: e.reopened,
    submissionState: "unavailable",
    submittedAt: null,
    submittedAtTitle: null,
    publishedAt: formatHistoryTimestamp(e.publishedAt, now, locale, timeZone),
    publishedAtTitle: formatHistoryTitle(e.publishedAt, now, locale, timeZone),
    createdAt: null,
    createdAtTitle: null,
    lastEditAt: null,
    lastEditAtTitle: null,
    trafficLights: e.trafficLights,
    markedWithoutRiskCount: e.markedWithoutRiskCount,
    itemCount: e.itemCount,
    riskCount: e.riskCount,
    decisionCount: e.decisionCount,
    priorityCount: e.priorityCount,
    productCount: e.productCount,
  }));
}
