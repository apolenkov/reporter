"use client";

import { type CanonicalStatus, MS_PER_WEEK } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import { StatusGlyph } from "../../../../shared/ui/feedback/slide-status-badge";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { HistoryEntry } from "../../../report-sections";
import { COMPARISON_ROWS, type WeekTone, worstWeekTone } from "../history/lead-history-stats";
import { RetainedDraftsHost, UnfinishedDraftsRow } from "../history/unfinished-drafts-row";

const EDGE_COLOR: Readonly<Record<WeekTone, string>> = {
  blocked: "var(--color-destructive)",
  "at-risk": "var(--color-status-dot-at-risk)",
  "on-track": "var(--color-brand-accent)",
  none: "var(--color-border)",
};

interface LeadHistoryListProps {
  readonly limit?: number | undefined;
  readonly entries: readonly HistoryEntry[];
}

function TrafficDot({ status, short, count }: TrafficChip) {
  const t = useTranslations("leadPeriod");
  return (
    <span className="inline-flex h-7 min-w-12 items-center justify-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-card)_70%,transparent)] px-2 text-xs font-semibold text-[var(--color-foreground)]">
      <StatusGlyph status={status} className="size-3" />
      {t("fillFrom.productCount", { count })} {short}
    </span>
  );
}

interface TrafficChip {
  readonly status: CanonicalStatus;
  readonly short: string;
  readonly count: number;
}

function trafficChips(
  lights: HistoryEntry["trafficLights"],
  t: AppTranslator<"leadPeriod">,
): TrafficChip[] {
  const chips: TrafficChip[] = [
    { status: "on-track", short: t("historyList.onTrackShort"), count: lights.green },
    { status: "at-risk", short: t("historyList.atRiskShort"), count: lights.yellow },
    {
      status: "blocked",
      short: t("historyList.blockedShort", { count: lights.red }),
      count: lights.red,
    },
    { status: "empty", short: t("historyList.emptyShort"), count: lights.empty },
  ];
  return chips.filter(({ count }) => count > 0);
}

function TrafficChips({ lights }: { readonly lights: HistoryEntry["trafficLights"] }) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {trafficChips(lights, t).map((chip) => (
        <TrafficDot key={chip.status} status={chip.status} short={chip.short} count={chip.count} />
      ))}
    </div>
  );
}

const STATUS_BADGES = {
  submitted: { tone: "success", labelKey: "historyList.statusSubmitted" },
  published: { tone: "success", labelKey: "historyList.statusPublished" },
  reopened: { tone: "atRisk", labelKey: "historyList.statusReopened" },
  archived: { tone: "primarySolid", labelKey: "historyList.statusArchived" },
  draft: { tone: "atRisk", labelKey: "historyList.statusDraft" },
} as const;

function StatusBadge({ status }: { readonly status: HistoryEntry["status"] }) {
  const t = useTranslations("leadPeriod");
  const { tone, labelKey } = STATUS_BADGES[status];
  return (
    <Badge tone={tone} className="gap-1 px-3 py-1">
      {t(labelKey)}
    </Badge>
  );
}

const HEALTH_PARTS = [
  { light: "green", labelKey: "historyList.onTrackCount" },
  { light: "yellow", labelKey: "historyList.atRiskCount" },
  { light: "red", labelKey: "historyList.blockedCount" },
  { light: "empty", labelKey: "historyList.emptyCount" },
] as const;

function describeHealth(lights: HistoryEntry["trafficLights"], t: AppTranslator<"leadPeriod">) {
  const productCount = lights.green + lights.yellow + lights.red + lights.empty;
  if (productCount === 0) return t("historyList.noStatuses");
  if (lights.green === productCount) return t("historyList.allOnTrack");
  const statusParts = HEALTH_PARTS.filter(({ light }) => lights[light] > 0).map(
    ({ light, labelKey }) => t(labelKey, { count: lights[light] }),
  );

  return t("historyList.productStatuses", {
    count: productCount,
    statuses: statusParts.join(", "),
  });
}

function buildHistorySummary(
  entry: HistoryEntry,
  t: AppTranslator<"leadPeriod">,
  tc: AppTranslator<"common">,
) {
  const marked = entry.markedWithoutRiskCount ?? 0;
  const scopeParts = [
    marked > 0 ? tc("statuses.markedCount", { count: marked }) : null,
    entry.itemCount > 0 ? t("historyList.countItem", { count: entry.itemCount }) : null,
    entry.riskCount > 0 ? t("historyList.countRisk", { count: entry.riskCount }) : null,
    entry.decisionCount > 0 ? t("historyList.countDecision", { count: entry.decisionCount }) : null,
  ].filter((part): part is string => part !== null);

  return [describeHealth(entry.trafficLights, t), ...scopeParts].join(" · ");
}

function TimelineRow({
  label,
  value,
  title,
  muted = false,
}: {
  readonly label: string;
  readonly value: string;
  readonly title?: string | null | undefined;
  readonly muted?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 text-xs">
      <span className="min-w-0 flex-1 basis-20 text-[var(--color-muted-foreground)]">{label}</span>
      <span
        className={
          muted
            ? "ml-auto min-w-0 text-right text-[var(--color-muted-foreground)]"
            : "ml-auto min-w-0 text-right font-medium text-[var(--color-foreground)]"
        }
      >
        {value}
        {title ? (
          <span className="block font-normal text-[var(--color-muted-foreground)]">{title}</span>
        ) : null}
      </span>
    </div>
  );
}

function SubmissionRow({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  return (
    <>
      {entry.submissionState === "submitted" && entry.submittedAt && (
        <TimelineRow
          label={t("historyList.submitted")}
          value={entry.submittedAt}
          title={entry.submittedAtTitle}
        />
      )}
      {entry.submissionState === "not-submitted" && (
        <TimelineRow
          label={t("historyList.submitted")}
          value={t("historyList.notSubmitted")}
          muted
        />
      )}
    </>
  );
}

function HistoryTimeline({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="mt-4 space-y-1.5 border-t border-[var(--color-border-subtle)] pt-3">
      {entry.createdAt && (
        <TimelineRow
          label={t("historyList.created")}
          value={entry.createdAt}
          title={entry.createdAtTitle}
        />
      )}
      {entry.lastEditAt && (
        <TimelineRow
          label={t("historyList.lastEdit")}
          value={entry.lastEditAt}
          title={entry.lastEditAtTitle}
        />
      )}
      <SubmissionRow entry={entry} />
      {entry.publishedAt ? (
        <TimelineRow
          label={entry.reopened ? t("historyList.lastPublished") : t("historyList.published")}
          value={entry.publishedAt}
          title={entry.publishedAtTitle}
        />
      ) : null}
    </div>
  );
}

function changedFigure(
  entry: HistoryEntry,
  previous: HistoryEntry,
  t: AppTranslator<"leadPeriod">,
) {
  const row = COMPARISON_ROWS.find(({ pick }) => pick(previous) !== pick(entry));
  if (row)
    return {
      label: t(`historySidebar.${row.key}`),
      before: row.pick(previous),
      now: row.pick(entry),
    };
  if (entry.decisionCount !== previous.decisionCount) {
    return {
      label: t("historyList.decisions"),
      before: previous.decisionCount,
      now: entry.decisionCount,
    };
  }
  const before = previous.markedWithoutRiskCount;
  const now = entry.markedWithoutRiskCount;
  if (before !== undefined && now !== undefined && before !== now) {
    return { label: t("historyList.marks"), before, now };
  }
  return null;
}

function firstDifference(
  entry: HistoryEntry,
  previous: HistoryEntry | undefined,
  t: AppTranslator<"leadPeriod">,
) {
  if (
    !entry.periodStart ||
    !previous?.periodStart ||
    entry.periodStart.getTime() - previous.periodStart.getTime() !== MS_PER_WEEK
  ) {
    return t("historyList.noPrevious");
  }
  const change = changedFigure(entry, previous, t);
  if (change) return t("historyList.change", change);
  const oldStatus = previous.archived ? "archived" : previous.status;
  const status = entry.archived ? "archived" : entry.status;
  return status === oldStatus
    ? t("historyList.same")
    : `${t(STATUS_BADGES[oldStatus].labelKey)} → ${t(STATUS_BADGES[status].labelKey)}`;
}

function HistoryLink({ entry }: { readonly entry: HistoryEntry }) {
  const locale = useAppLocale();
  return (
    <Link
      href={entry.href ?? `${LEAD_REPORT_ROUTE}/${entry.periodId}`}
      className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3 px-2 text-sm font-semibold hover:underline"
      style={{ borderLeft: `3px solid ${EDGE_COLOR[worstWeekTone(entry)]}` }}
    >
      <span>{joinPeriodLabel(entry.weekLabel, entry.dateRange, locale)}</span>
      <StatusBadge status={entry.archived ? "archived" : entry.status} />
    </Link>
  );
}

function HistoryRow({
  entry,
  previous,
}: {
  readonly entry: HistoryEntry;
  readonly previous: HistoryEntry | undefined;
}) {
  const t = useTranslations("leadPeriod");
  const tc = useTranslations("common");
  return (
    <>
      <HistoryLink entry={entry} />
      <details className="min-w-0 px-2 text-sm open:w-full">
        <summary className="min-h-11 cursor-pointer py-3">
          {firstDifference(entry, previous, t)}
        </summary>
        <TrafficChips lights={entry.trafficLights} />
        <p className="mt-3 text-compact leading-5 text-[var(--color-muted-foreground)]">
          {buildHistorySummary(entry, t, tc)}
        </p>
        <HistoryTimeline entry={entry} />
      </details>
    </>
  );
}

export function LeadHistoryList({ entries, limit }: LeadHistoryListProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  if (entries.length === 0) {
    return <EmptyState size="compact" title={t("historyList.empty")} />;
  }

  return (
    <RetainedDraftsHost>
      {(onView) => (
        <div className="grid grid-cols-1 gap-2">
          {entries.slice(0, limit).map((entry, index) => (
            <div
              key={entry.id}
              className="card-surface flex min-w-0 flex-wrap items-center justify-between gap-x-2 p-2"
            >
              <HistoryRow entry={entry} previous={entries[index + 1]} />
              <UnfinishedDraftsRow entry={entry} onView={onView} />
            </div>
          ))}
        </div>
      )}
    </RetainedDraftsHost>
  );
}
