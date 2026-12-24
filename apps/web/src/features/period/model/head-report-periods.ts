import type { CompiledHistoryEntry, WeeklyReportGetResponse } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import type { ReportPeriod } from "../../report-sections";
import { toNavigationPeriod } from "../../report-sections";

type ActivePeriodData = Extract<WeeklyReportGetResponse, { status: "active" }>;

interface PrependCandidate {
  readonly id: string;
  readonly data: ActivePeriodData;
}

function entryPeriodState(entry: CompiledHistoryEntry): NonNullable<ReportPeriod["periodState"]> {
  if (entry.archived) return "archived";
  if (entry.reopened) return "open";
  return "published";
}

interface PeriodContext {
  readonly activeReportId: string | null;
  readonly locale: AppLocale;
}

function historyEntryToPeriod(
  entry: CompiledHistoryEntry,
  lifecycleCandidate: PrependCandidate | undefined,
  { activeReportId, locale }: PeriodContext,
): ReportPeriod {
  // A live lifecycle candidate owns the current envelope for ITS report: a
  // reopened period may be re-dated while the compiled entry keeps the frozen
  // snapshot. The displayed candidate is keyed by the URL id, but its payload
  // may describe a different report (e.g. the active week resolved for a
  // superseded id) — never project that envelope onto this entry.
  const live =
    lifecycleCandidate?.data.reportId === entry.reportId ? lifecycleCandidate.data : undefined;
  return toNavigationPeriod({
    id: entry.reportId,
    periodStart: live?.periodStart ?? entry.periodStart,
    periodEnd: live?.periodEnd ?? entry.periodEnd,
    archived: live?.archived ?? entry.archived,
    isCurrent: entry.reportId === activeReportId,
    periodState: live?.periodState ?? entryPeriodState(entry),
    locale,
  });
}

function candidateToPeriod(
  candidate: PrependCandidate,
  { activeReportId, locale }: PeriodContext,
): ReportPeriod {
  const { data } = candidate;
  return toNavigationPeriod({
    id: candidate.id,
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    archived: data.archived,
    isCurrent: candidate.id === activeReportId,
    periodState: data.periodState,
    locale,
  });
}

export type PeriodTarget =
  string | { readonly reportId: string; readonly locale?: AppLocale | undefined };

export interface HeadPeriodsSource {
  readonly active: WeeklyReportGetResponse | undefined;
  readonly displayed: WeeklyReportGetResponse | undefined;
  readonly target: PeriodTarget;
}

function readTarget(target: PeriodTarget): {
  readonly reportId: string;
  readonly locale: AppLocale;
} {
  if (typeof target === "string") return { reportId: target, locale: "en" };
  return { reportId: target.reportId, locale: target.locale ?? "en" };
}

function activePeriodData(response: WeeklyReportGetResponse | undefined): ActivePeriodData | null {
  return response && response.status !== "no-period" ? response : null;
}

function prependCandidates(
  active: ActivePeriodData | null,
  displayed: ActivePeriodData | null,
  displayedId: string,
): readonly PrependCandidate[] {
  const activeCandidate = active ? { id: active.reportId, data: active } : null;
  const displayedCandidate = displayed ? { id: displayedId, data: displayed } : null;
  return [activeCandidate, displayedCandidate].filter(
    (candidate): candidate is PrependCandidate => candidate !== null,
  );
}

function missingPeriods(
  candidates: readonly PrependCandidate[],
  historyPeriods: readonly ReportPeriod[],
  context: PeriodContext,
): readonly ReportPeriod[] {
  const { list } = candidates.reduce<{
    readonly list: readonly ReportPeriod[];
    readonly seen: ReadonlySet<string>;
  }>(
    (acc, candidate) =>
      acc.seen.has(candidate.id)
        ? acc
        : {
            list: [...acc.list, candidateToPeriod(candidate, context)],
            seen: new Set([...acc.seen, candidate.id]),
          },
    { list: [], seen: new Set(historyPeriods.map((period) => period.id)) },
  );
  return list;
}

// Prepend current + displayed weeks when history omits them. Prepended entry
// ids must be reportIds so the navigator's `p.id === pathReportId` match works.
export function deriveHeadPeriods(
  historyEntries: readonly CompiledHistoryEntry[],
  { active, displayed, target }: HeadPeriodsSource,
): readonly ReportPeriod[] {
  const { reportId, locale } = readTarget(target);
  const activeData = activePeriodData(active);
  const context = { activeReportId: activeData?.reportId ?? null, locale };
  const candidates = prependCandidates(activeData, activePeriodData(displayed), reportId);
  const historyPeriods = historyEntries.map((entry) =>
    historyEntryToPeriod(
      entry,
      candidates.find((candidate) => candidate.id === entry.reportId),
      context,
    ),
  );
  const prepended = missingPeriods(candidates, historyPeriods, context);

  // Newest-first; a stable sort keeps the active-then-displayed prepend order
  // for same-week ties.
  return [...prepended, ...historyPeriods].sort(
    (left, right) => right.periodStart.getTime() - left.periodStart.getTime(),
  );
}
