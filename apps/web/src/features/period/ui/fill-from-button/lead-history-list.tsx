"use client";

import type { CanonicalStatus } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import { StatusGlyph } from "../../../../shared/ui/feedback/slide-status-badge";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { HistoryEntry } from "../../../report-sections";
import { type WeekTone, worstWeekTone } from "../history/lead-history-stats";
import { RetainedDraftsHost, UnfinishedDraftsRow } from "../history/unfinished-drafts-row";

const EDGE_COLOR: Readonly<Record<WeekTone, string>> = {
  blocked: "var(--color-destructive)",
  "at-risk": "var(--color-status-dot-at-risk)",
  "on-track": "var(--color-brand-accent)",
  none: "var(--color-border)",
};

interface LeadHistoryListProps {
  readonly entries: readonly HistoryEntry[];
}

function TrafficDot({
  status,
  short,
  count,
}: {
  readonly status: CanonicalStatus;
  readonly short: string;
  readonly count: number;
}) {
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

function HistoryCardHeader({ entry }: { readonly entry: HistoryEntry }) {
  const locale = useAppLocale();
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="text-base font-semibold tracking-[-0.01em] text-[var(--color-foreground)]">
        {joinPeriodLabel(entry.weekLabel, entry.dateRange, locale)}
      </span>
      <StatusBadge status={entry.archived ? "archived" : entry.status} />
    </div>
  );
}

function HistoryCard({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  const tc = useTranslations("common");
  return (
    <Link
      // card clicks land on the addressed URL so the browser tab can be
      // bookmarked and shared. `entry.periodId` already maps to the
      // report id via mapHistoryEntries.
      href={entry.href ?? `${LEAD_REPORT_ROUTE}/${entry.periodId}`}
      className="card-surface card-surface-hover group block p-5 transition-[box-shadow,border-color,background-color]"
      // The edge repeats the worst status the chips below name in words.
      style={{
        textDecoration: "none",
        color: "inherit",
        borderLeft: `3px solid ${EDGE_COLOR[worstWeekTone(entry)]}`,
      }}
    >
      <HistoryCardHeader entry={entry} />

      <TrafficChips lights={entry.trafficLights} />

      <p className="mt-3 line-clamp-4 text-compact leading-5 text-[var(--color-muted-foreground)]">
        {buildHistorySummary(entry, t, tc)}
      </p>

      <HistoryTimeline entry={entry} />
    </Link>
  );
}

export function LeadHistoryList({ entries }: LeadHistoryListProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  if (entries.length === 0) {
    return <EmptyState size="compact" title={t("historyList.empty")} />;
  }

  return (
    <RetainedDraftsHost>
      {(onView) => (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {entries.map((entry) => (
            <div key={entry.id} className="flex min-w-0 flex-col">
              <HistoryCard entry={entry} />
              <UnfinishedDraftsRow entry={entry} onView={onView} />
            </div>
          ))}
        </div>
      )}
    </RetainedDraftsHost>
  );
}
