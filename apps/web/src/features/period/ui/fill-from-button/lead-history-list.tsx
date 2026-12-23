"use client";

import type { CanonicalStatus } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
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
  label,
  short,
  count,
}: {
  readonly status: CanonicalStatus;
  readonly label: string;
  readonly short: string;
  readonly count: number;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <span
      role="img"
      className="inline-flex h-7 min-w-12 items-center justify-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-border-subtle)] bg-[color-mix(in_srgb,var(--color-card)_70%,transparent)] px-2 text-xs font-semibold text-[var(--color-foreground)]"
      aria-label={t("historyList.trafficLabel", { label, count })}
    >
      <StatusGlyph status={status} className="size-3" />
      {count} {short}
    </span>
  );
}

function TrafficChips({ lights }: { readonly lights: HistoryEntry["trafficLights"] }) {
  const t = useTranslations("leadPeriod");
  const chips = (
    [
      {
        status: "on-track",
        label: t("historyList.onTrackStatuses"),
        short: t("historyList.onTrackShort"),
        count: lights.green,
      },
      {
        status: "at-risk",
        label: t("historyList.atRiskStatuses"),
        short: t("historyList.atRiskShort"),
        count: lights.yellow,
      },
      {
        status: "blocked",
        label: t("historyList.blockedStatuses"),
        short: t("historyList.blockedShort"),
        count: lights.red,
      },
      {
        status: "empty",
        label: t("historyList.emptyStatuses"),
        short: t("historyList.emptyShort"),
        count: lights.empty,
      },
    ] satisfies readonly {
      status: CanonicalStatus;
      label: string;
      short: string;
      count: number;
    }[]
  ).filter(({ count }) => count > 0);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <TrafficDot key={chip.label} {...chip} />
      ))}
    </div>
  );
}

function StatusBadge({ status }: { readonly status: HistoryEntry["status"] }) {
  const t = useTranslations("leadPeriod");
  if (status === "submitted") {
    return (
      <Badge tone="success" className="gap-1 px-3 py-1">
        {t("historyList.statusSubmitted")}
      </Badge>
    );
  }
  if (status === "published") {
    return (
      <Badge tone="success" className="gap-1 px-3 py-1">
        {t("historyList.statusPublished")}
      </Badge>
    );
  }
  if (status === "reopened") {
    return (
      <Badge tone="atRisk" className="gap-1 px-3 py-1">
        {t("historyList.statusReopened")}
      </Badge>
    );
  }
  if (status === "archived") {
    return (
      <Badge tone="primarySolid" className="gap-1 px-3 py-1">
        {t("historyList.statusArchived")}
      </Badge>
    );
  }
  return (
    <Badge tone="atRisk" className="gap-1 px-3 py-1">
      {t("historyList.statusDraft")}
    </Badge>
  );
}

function describeHealth(lights: HistoryEntry["trafficLights"], t: AppTranslator<"leadPeriod">) {
  const productCount = lights.green + lights.yellow + lights.red + lights.empty;
  if (productCount === 0) return t("historyList.noStatuses");
  if (lights.green === productCount) return t("historyList.allOnTrack");
  const statusParts = [
    lights.green > 0 ? t("historyList.onTrackCount", { count: lights.green }) : null,
    lights.yellow > 0 ? t("historyList.atRiskCount", { count: lights.yellow }) : null,
    lights.red > 0 ? t("historyList.blockedCount", { count: lights.red }) : null,
    lights.empty > 0 ? t("historyList.emptyCount", { count: lights.empty }) : null,
  ].filter((part): part is string => part !== null);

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
      <span className="text-[var(--color-muted-foreground)]">{label}</span>
      <span
        className={
          muted
            ? "min-w-0 text-right text-[var(--color-muted-foreground)]"
            : "min-w-0 text-right font-medium text-[var(--color-foreground)]"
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

function HistoryCard({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  const tc = useTranslations("common");
  const locale = useAppLocale();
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="text-base font-semibold tracking-[-0.01em] text-[var(--color-foreground)]">
          {joinPeriodLabel(entry.weekLabel, entry.dateRange, locale)}
        </span>
        <StatusBadge status={entry.archived ? "archived" : entry.status} />
      </div>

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
    return (
      <div className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-card)] p-8 text-center">
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("historyList.empty")}</p>
      </div>
    );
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
