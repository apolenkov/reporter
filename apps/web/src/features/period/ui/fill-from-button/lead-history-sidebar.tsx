"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { deriveHistoryStats, type HistoryStats } from "../history/lead-history-stats";

interface LeadHistorySidebarProps {
  readonly entries: readonly HistoryEntry[];
  // Counted over the whole history, not over the entries the filter leaves.
  readonly streak: number;
  readonly summaryTitle?: string;
  readonly showStatus?: boolean;
  // Head/viewer surfaces use third-person copy for another person's section.
  readonly viewerMode?: boolean;
}

// The compared weeks come from `entries`, the same result the list renders.
export function LeadHistorySidebar({
  entries,
  streak,
  summaryTitle,
  showStatus = true,
  viewerMode = false,
}: LeadHistorySidebarProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const stats = deriveHistoryStats(entries);
  const title = summaryTitle ?? t("historySidebar.defaultTitle");

  return (
    <aside aria-label={title}>
      <div className="space-y-4">
        <SummaryCard title={title} stats={stats} viewerMode={viewerMode} />
        {showStatus && (
          <SubmissionStatusCard streak={streak} total={stats.total} viewerMode={viewerMode} />
        )}
      </div>
    </aside>
  );
}

interface ComparisonRow {
  readonly key: "blocked" | "atRisk" | "onTrack" | "noStatus" | "risks" | "items";
  readonly pick: (entry: HistoryEntry) => number;
}

const COMPARISON_ROWS: readonly ComparisonRow[] = [
  { key: "blocked", pick: ({ trafficLights }) => trafficLights.red },
  { key: "atRisk", pick: ({ trafficLights }) => trafficLights.yellow },
  { key: "onTrack", pick: ({ trafficLights }) => trafficLights.green },
  { key: "noStatus", pick: ({ trafficLights }) => trafficLights.empty },
  { key: "risks", pick: ({ riskCount }) => riskCount },
  { key: "items", pick: ({ itemCount }) => itemCount },
];

function SummaryCard({
  title,
  stats,
  viewerMode,
}: {
  readonly title: string;
  readonly stats: HistoryStats;
  readonly viewerMode: boolean;
}) {
  const t = useTranslations("leadPeriod");
  const { submitted, total, latest, previous } = stats;
  return (
    <SidebarCard title={title}>
      {latest ? (
        <WeekComparison latest={latest} previous={previous} />
      ) : (
        <p className="text-compact text-[var(--color-muted-foreground)]">
          {t("historySidebar.nothingToCompare")}
        </p>
      )}
      {!viewerMode && total > 0 && (
        <p className="mt-3 text-compact text-[var(--color-muted-foreground)]">
          {t("historySidebar.submittedOfTotal", { submitted, total })}
        </p>
      )}
    </SidebarCard>
  );
}

function comparisonRows(latest: HistoryEntry, previous: HistoryEntry | undefined) {
  return COMPARISON_ROWS.map(({ key, pick }) => ({
    key,
    now: pick(latest),
    before: previous && pick(previous),
  })).filter(({ key, now, before }) => key !== "noStatus" || now > 0 || (before ?? 0) > 0);
}

function ComparisonList({ rows }: { readonly rows: ReturnType<typeof comparisonRows> }) {
  const t = useTranslations("leadPeriod");
  return (
    <dl className="mt-3 space-y-1.5 text-compact">
      {rows.map(({ key, now, before }) => (
        <div key={key} className="flex flex-wrap items-baseline justify-between gap-x-3">
          <dt className="min-w-0 break-words hyphens-auto text-[var(--color-muted-foreground)]">
            {t(`historySidebar.${key}`)}
          </dt>
          <dd className="ml-auto whitespace-nowrap text-right">
            <span className="font-semibold text-[var(--color-foreground)]">{now}</span>
            {before !== undefined && (
              <span className="ml-2 text-[var(--color-muted-foreground)]">
                {t("historySidebar.before", { count: before })}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function WeekComparison({
  latest,
  previous,
}: {
  readonly latest: HistoryEntry;
  readonly previous: HistoryEntry | undefined;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <>
      <p className="break-words hyphens-auto text-compact text-[var(--color-foreground)]">
        {previous
          ? t("historySidebar.comparedWeeks", {
              latest: latest.weekLabel,
              previous: previous.weekLabel,
            })
          : t("historySidebar.onlyWeek", { latest: latest.weekLabel })}
      </p>
      <ComparisonList rows={comparisonRows(latest, previous)} />
    </>
  );
}

function LongStreak({
  streak,
  total,
  viewerMode,
}: {
  readonly streak: number;
  readonly total: number;
  readonly viewerMode: boolean;
}) {
  const t = useTranslations("leadPeriod");
  const copy = viewerMode
    ? t("historySidebar.streakCompleted", { count: streak })
    : t("historySidebar.streakSubmitted", { count: streak });
  return (
    <p className="text-compact text-[var(--color-foreground)]">
      {/* The list may hide archived weeks, so a longer streak says where it comes from. */}
      {streak > total ? `${copy} ${t("historySidebar.streakWithArchive")}` : copy}
    </p>
  );
}

const RECENT_COPY = {
  viewer: {
    one: "historySidebar.recentCompleted",
    none: "historySidebar.noHistoryViewer",
    missed: "historySidebar.recentNotCompletedViewer",
  },
  lead: {
    one: "historySidebar.recentSubmitted",
    none: "historySidebar.noHistoryLead",
    missed: "historySidebar.recentNotCompletedLead",
  },
} as const;

function recentKind(streak: number, total: number): "one" | "none" | "missed" {
  if (streak === 1) return "one";
  return total === 0 ? "none" : "missed";
}

function StreakLine({
  streak,
  total,
  viewerMode,
}: {
  readonly streak: number;
  readonly total: number;
  readonly viewerMode: boolean;
}) {
  const t = useTranslations("leadPeriod");
  if (streak >= 2) {
    return <LongStreak streak={streak} total={total} viewerMode={viewerMode} />;
  }
  const kind = recentKind(streak, total);
  const color =
    kind === "none" ? "text-[var(--color-muted-foreground)]" : "text-[var(--color-foreground)]";
  return (
    <p className={`text-compact ${color}`}>
      {t(RECENT_COPY[viewerMode ? "viewer" : "lead"][kind])}
    </p>
  );
}

function SubmissionStatusCard({
  streak,
  total,
  viewerMode,
}: {
  readonly streak: number;
  readonly total: number;
  readonly viewerMode: boolean;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <SidebarCard title={t("historySidebar.submissionStatus")}>
      <StreakLine streak={streak} total={total} viewerMode={viewerMode} />
    </SidebarCard>
  );
}

function SidebarCard({
  title,
  children,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-sidebar-card)]">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.1em] text-[var(--color-muted-foreground)]">
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}
