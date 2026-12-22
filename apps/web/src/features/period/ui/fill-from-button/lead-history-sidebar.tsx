"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { deriveHistoryStats, type HistoryStats } from "../history/lead-history-stats";

interface LeadHistorySidebarProps {
  readonly entries: readonly HistoryEntry[];
  readonly summaryTitle?: string;
  readonly showStatus?: boolean;
  // Head/viewer surfaces use third-person copy for another person's section.
  readonly viewerMode?: boolean;
}

// Every number is derived from `entries`, so the rail stays a pure
// presentational fork of the same query result the list renders — no second
// fetch to keep in sync.
export function LeadHistorySidebar({
  entries,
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
        {showStatus && <SubmissionStatusCard stats={stats} viewerMode={viewerMode} />}
      </div>
    </aside>
  );
}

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
  const { submitted, total, completionRate, avgItems, totalRisks, excludedCount } = stats;
  return (
    <SidebarCard title={title}>
      <StatGrid>
        <Stat
          label={
            viewerMode ? t("historySidebar.periodsCompleted") : t("historySidebar.submissions")
          }
          value={`${submitted}/${total}`}
          accent="primary"
        />
        <Stat
          label={t("historySidebar.completionRate")}
          value={`${completionRate}%`}
          accent="primary"
        />
        <Stat label={t("historySidebar.avgItems")} value={submitted > 0 ? `${avgItems}` : "—"} />
        <Stat
          label={t("historySidebar.totalRisks")}
          value={`${totalRisks}`}
          accent={totalRisks > 0 ? "warn" : "muted"}
        />
      </StatGrid>
      {excludedCount > 0 && (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {t("historySidebar.excludedWeeks", { count: excludedCount })}
        </p>
      )}
      <TrafficLightFooter stats={stats} />
    </SidebarCard>
  );
}

// Traffic-light footer — same colors as the row chips so the rail
// reads as an aggregate of the cards beside it.
function TrafficLightFooter({ stats }: { readonly stats: HistoryStats }) {
  const t = useTranslations("leadPeriod");
  const { totalGreen, totalYellow, totalRed, totalEmpty, submitted } = stats;
  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted-foreground)]"
      aria-label={t("historySidebar.trafficAria", {
        green: totalGreen,
        yellow: totalYellow,
        red: totalRed,
        empty: totalEmpty,
        count: submitted,
      })}
    >
      <span className="inline-flex items-center gap-1">
        <span className="h-2 w-2 rounded-full bg-[var(--color-brand-accent)]" aria-hidden="true" />{" "}
        {t("historySidebar.onTrack", { count: totalGreen })}
      </span>
      <span className="inline-flex items-center gap-1">
        <span
          className="h-2 w-2 rounded-full bg-[var(--color-status-dot-at-risk)]"
          aria-hidden="true"
        />{" "}
        {t("historySidebar.atRisk", { count: totalYellow })}
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="h-2 w-2 rounded-full bg-[var(--color-destructive)]" aria-hidden="true" />{" "}
        {t("historySidebar.blocked", { count: totalRed })}
      </span>
      {totalEmpty > 0 && (
        <span className="inline-flex items-center gap-1">
          <span
            className="h-2 w-2 rounded-full bg-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />{" "}
          {t("historySidebar.noStatus", { count: totalEmpty })}
        </span>
      )}
      {/* Denominator is completed periods only (same set as traffic-light sums). */}
      <span className="ml-auto">{t("historySidebar.across", { count: submitted })}</span>
    </div>
  );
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
    return (
      <p className="text-[13px] text-[var(--color-foreground)]">
        {viewerMode ? t("historySidebar.streakCompleted") : t("historySidebar.streakSubmitted")}{" "}
        <strong>{streak}</strong>
        {t("historySidebar.streakWeeksSuffix")}
      </p>
    );
  }
  if (streak === 1) {
    return (
      <p className="text-[13px] text-[var(--color-foreground)]">
        {viewerMode ? t("historySidebar.recentCompleted") : t("historySidebar.recentSubmitted")}
      </p>
    );
  }
  if (total === 0) {
    return (
      <p className="text-[13px] text-[var(--color-muted-foreground)]">
        {viewerMode ? t("historySidebar.noHistoryViewer") : t("historySidebar.noHistoryLead")}
      </p>
    );
  }
  return (
    <p className="text-[13px] text-[var(--color-foreground)]">
      {viewerMode
        ? t("historySidebar.recentNotCompletedViewer")
        : t("historySidebar.recentNotCompletedLead")}
    </p>
  );
}

function SubmissionStatusCard({
  stats,
  viewerMode,
}: {
  readonly stats: HistoryStats;
  readonly viewerMode: boolean;
}) {
  const t = useTranslations("leadPeriod");
  const { streak, total, totalRed } = stats;
  return (
    <SidebarCard title={t("historySidebar.submissionStatus")}>
      <StreakLine streak={streak} total={total} viewerMode={viewerMode} />
      {totalRed > 0 && (
        <p className="mt-2 text-[12px] text-[var(--color-muted-foreground)]">
          {t("historySidebar.blockedTraffic", { count: totalRed })}
        </p>
      )}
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

function StatGrid({ children }: { readonly children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-3">{children}</div>;
}

function statValueColor(accent: "foreground" | "primary" | "warn" | "muted"): string {
  if (accent === "primary") return "var(--color-brand-accent)";
  if (accent === "warn") return "var(--color-status-at-risk-fg)";
  if (accent === "muted") return "var(--color-muted-foreground)";
  return "var(--color-foreground)";
}

function Stat({
  label,
  value,
  accent = "foreground",
}: {
  readonly label: string;
  readonly value: string;
  readonly accent?: "foreground" | "primary" | "warn" | "muted";
}) {
  const valueColor = statValueColor(accent);
  return (
    <div className="flex h-full flex-col justify-between rounded-md bg-[var(--color-priority-row-bg)] px-3 py-2">
      <div
        className="font-[family-name:var(--font-sans)] text-lg font-semibold leading-none tabular-nums"
        style={{ color: valueColor }}
      >
        {value}
      </div>
      <div className="mt-1 text-xs leading-tight text-[var(--color-muted-foreground)]">{label}</div>
    </div>
  );
}
