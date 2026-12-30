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
import { DEFAULT_SUBMIT_STATUS } from "./lead-submit-payload";

// History rows use a presentation-only submission state; API payload types stay
// owned by @weeklyreport/shared.
type HistorySubmissionState = "submitted" | "not-submitted" | "unavailable";

export interface HistoryEntry {
  id: string;
  periodId: string;
  href?: string | undefined;
  periodStart?: Date;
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

/** What history labels format against: the reference moment, language and zone. */
interface HistoryFormatContext {
  now: Date;
  locale: AppLocale;
  timeZone: string;
}

/** The optional part of a history mapping call: English on UTC when absent. */
interface HistoryFormatOptions {
  readonly locale?: AppLocale | undefined;
  readonly timeZone?: string | undefined;
}

function formatHistoryTimestamp(
  value: Date | null | undefined,
  context: HistoryFormatContext,
): string | null {
  if (value == null) return null;
  // The last day reads as "2 hours ago"; an older moment names its organization day.
  return context.now.getTime() - value.getTime() < MS_PER_DAY
    ? formatRelativePast(value, {
        now: context.now,
        timeZone: context.timeZone,
        variant: "long",
        locale: context.locale,
      })
    : formatOrganizationDate(value, context.timeZone, context.locale);
}

// The hint on a history date: the exact moment with its zone.
function formatHistoryTitle(
  value: Date | null | undefined,
  context: HistoryFormatContext,
): string | null {
  return value == null
    ? null
    : formatOrganizationMomentWithYear(value, context.timeZone, {
        locale: context.locale,
        now: context.now,
      });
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

/** The four rendered moment fields of a section row, each with its hover title. */
function historyMomentFields(e: MyHistoryEntry, context: HistoryFormatContext) {
  const lastEdit = e.lastEditAt ?? e.updatedAt;
  return {
    submittedAt: formatHistoryTimestamp(e.submittedAt, context),
    submittedAtTitle: formatHistoryTitle(e.submittedAt, context),
    publishedAt: formatHistoryTimestamp(e.publishedAt, context),
    publishedAtTitle: formatHistoryTitle(e.publishedAt, context),
    createdAt: formatHistoryTimestamp(e.createdAt, context),
    createdAtTitle: formatHistoryTitle(e.createdAt, context),
    lastEditAt: formatHistoryTimestamp(lastEdit, context),
    lastEditAtTitle: formatHistoryTitle(lastEdit, context),
  };
}

// Only reports.myHistory calls this mapper. Compiled and submitted rows retain their saved counts.
function ownHistoryHealth(entry: MyHistoryEntry) {
  const lights = entry.trafficLights ?? { green: 0, yellow: 0, red: 0, empty: 0 };
  const preview =
    entry.sectionStatus === "draft" &&
    entry.submittedAt === null &&
    entry.reportStatus === "draft" &&
    !entry.archived;
  if (!preview)
    return { trafficLights: lights, markedWithoutRiskCount: entry.markedWithoutRiskCount };
  return {
    trafficLights: {
      ...lights,
      [DEFAULT_SUBMIT_STATUS]: lights[DEFAULT_SUBMIT_STATUS] + lights.empty,
      empty: 0,
    },
    markedWithoutRiskCount: 0,
  };
}

export function mapHistoryEntries(
  api: readonly MyHistoryEntry[],
  now: Date = new Date(),
  { locale = "en", timeZone = "UTC" }: HistoryFormatOptions = {},
): readonly HistoryEntry[] {
  const context = { now, locale, timeZone };
  return api.map((e) => ({
    id: e.sectionId,
    // API has no separate periodId; report id routes the read-only history page.
    periodId: e.reportId,
    periodStart: e.periodStart,
    weekLabel: formatWeekLabel(e.periodStart, locale),
    dateRange: formatPeriodRangeWithYear(e.periodStart, e.periodEnd, locale),
    // A reopened period's draft section reads "Reopened", as in compiled history.
    status: e.reopened && e.sectionStatus === "draft" ? "reopened" : e.sectionStatus,
    archived: e.archived ?? false,
    reopened: e.reopened,
    submissionState: historySubmissionState(e.submittedAt !== null, e.sectionStatus),
    ...historyMomentFields(e, context),
    ...ownHistoryHealth(e),
    itemCount: e.itemCount ?? 0,
    riskCount: e.riskCount ?? 0,
    decisionCount: e.decisionCount ?? 0,
    priorityCount: e.priorityCount ?? 0,
    productCount: e.productCount,
    publishedOmissions: e.publishedOmissions,
    retainedDrafts: e.retainedDrafts,
  }));
}

/** Compiled history names only its publication moment; the other fields stay absent. */
function compiledMomentFields(publishedAt: Date | null | undefined, context: HistoryFormatContext) {
  return {
    submittedAt: null,
    submittedAtTitle: null,
    publishedAt: formatHistoryTimestamp(publishedAt, context),
    publishedAtTitle: formatHistoryTitle(publishedAt, context),
    createdAt: null,
    createdAtTitle: null,
    lastEditAt: null,
    lastEditAtTitle: null,
  };
}

export function mapCompiledHistoryEntries(
  api: readonly CompiledHistoryEntry[],
  now: Date = new Date(),
  { locale = "en", timeZone = "UTC" }: HistoryFormatOptions = {},
): readonly HistoryEntry[] {
  const context = { now, locale, timeZone };
  return api.map((e) => ({
    id: e.reportId,
    periodId: e.reportId,
    href: `/reports/${encodeURIComponent(e.reportId)}`,
    periodStart: e.periodStart,
    weekLabel: formatWeekLabel(e.periodStart, locale),
    dateRange: formatPeriodRangeWithYear(e.periodStart, e.periodEnd, locale),
    status: compiledHistoryStatus(e.archived, e.reopened),
    archived: e.archived,
    reopened: e.reopened,
    submissionState: "unavailable",
    ...compiledMomentFields(e.publishedAt, context),
    trafficLights: e.trafficLights,
    markedWithoutRiskCount: e.markedWithoutRiskCount,
    itemCount: e.itemCount,
    riskCount: e.riskCount,
    decisionCount: e.decisionCount,
    priorityCount: e.priorityCount,
    productCount: e.productCount,
  }));
}
