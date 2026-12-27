"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { HistoryEntry } from "../../../report-sections";
import {
  compareHistoryWeeks,
  isComparableWeek,
  previousCompletedWeeks,
} from "../history/lead-history-stats";
import { RetainedDraftsHost, UnfinishedDraftsRow } from "../history/unfinished-drafts-row";

interface LeadHistoryListProps {
  readonly entries: readonly HistoryEntry[];
  readonly allEntries?: readonly HistoryEntry[];
}

const STATUS_BADGES = {
  submitted: { tone: "success", labelKey: "historyList.statusSubmitted" },
  published: { tone: "success", labelKey: "historyList.statusPublished" },
  reopened: { tone: "atRisk", labelKey: "historyList.statusReopened" },
  archived: { tone: "primarySolid", labelKey: "historyList.statusArchived" },
  draft: { tone: "atRisk", labelKey: "historyList.statusDraft" },
} as const;

function isReopenedDraft(entry: HistoryEntry): boolean {
  return entry.status !== "submitted" && (entry.reopened === true || entry.status === "reopened");
}

function defaultOutcome(entry: HistoryEntry, t: AppTranslator<"leadPeriod">) {
  const { tone, labelKey } = STATUS_BADGES[entry.archived ? "archived" : entry.status];
  return { tone, label: t(labelKey) };
}

function historyOutcome(entry: HistoryEntry, t: AppTranslator<"leadPeriod">) {
  if (entry.submissionState === "submitted" && entry.submittedAt) {
    return {
      tone: STATUS_BADGES.submitted.tone,
      label: t("historyList.submittedOn", { date: entry.submittedAt }),
    };
  }
  if (isReopenedDraft(entry)) {
    return { tone: STATUS_BADGES.reopened.tone, label: t("historyList.statusReopened") };
  }
  if (entry.submissionState === "not-submitted" && entry.publishedAt) {
    return {
      tone: STATUS_BADGES.published.tone,
      label: t("historyList.publishedWithoutSubmission"),
    };
  }
  return defaultOutcome(entry, t);
}

function StatusBadge({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  const { tone, label } = historyOutcome(entry, t);
  return (
    <Badge tone={tone} className="min-w-0 whitespace-normal text-sm">
      {label}
    </Badge>
  );
}

function describeHealth(lights: HistoryEntry["trafficLights"], t: AppTranslator<"leadPeriod">) {
  const { green, yellow, red, empty } = lights;
  if (green + yellow + red + empty === 0) return t("historyList.noStatuses");
  const deviations = [
    red > 0 ? t("historyList.blockedCount", { count: red }) : null,
    yellow > 0 ? t("historyList.atRiskCount", { count: yellow }) : null,
    empty > 0 ? t("historyList.emptyCount", { count: empty }) : null,
  ].filter((part): part is string => part !== null);
  return deviations.length === 0 ? t("historyList.allOnTrack") : deviations.join(", ");
}

function HistoryHealth({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  const tc = useTranslations("common");
  const marked = entry.markedWithoutRiskCount ?? 0;
  return (
    <p className="col-span-2 min-w-0 break-words text-sm text-[var(--color-muted-foreground)] md:col-span-1">
      {describeHealth(entry.trafficLights, t)}
      {marked > 0 ? ` · ${tc("statuses.markedCount", { count: marked })}` : null}
    </p>
  );
}

function HistoryAmounts({ entry }: { readonly entry: HistoryEntry }) {
  const t = useTranslations("leadPeriod");
  const parts = [
    entry.trafficLights.green > 0
      ? t("historyList.onTrackProducts", { count: entry.trafficLights.green })
      : null,
    entry.itemCount > 0 ? t("historyList.countItem", { count: entry.itemCount }) : null,
    entry.riskCount > 0 ? t("historyList.countRisk", { count: entry.riskCount }) : null,
    entry.decisionCount > 0 ? t("historyList.countDecision", { count: entry.decisionCount }) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? <p className="text-sm">{parts.join(" · ")}</p> : null;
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
      {entry.submissionState === "submitted" &&
        entry.submittedAtTitle &&
        entry.submittedAtTitle !== entry.submittedAt && (
          <TimelineRow label={t("historyList.submitted")} value={entry.submittedAtTitle} />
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

function HistoryWeekLink({ entry }: { readonly entry: HistoryEntry }) {
  const locale = useAppLocale();
  return (
    <Link
      href={entry.href ?? `${LEAD_REPORT_ROUTE}/${entry.periodId}`}
      className="col-span-2 flex min-h-11 min-w-0 flex-wrap items-center md:col-span-1 gap-x-2 gap-y-1 font-semibold text-[var(--color-foreground)]"
    >
      <span className="min-w-0 break-words">
        {joinPeriodLabel(entry.weekLabel, entry.dateRange, locale)}
      </span>
      <StatusBadge entry={entry} />
    </Link>
  );
}

function HistoryChange({
  entry,
  previous,
}: {
  readonly entry: HistoryEntry;
  readonly previous: HistoryEntry | undefined;
}) {
  const t = useTranslations("leadPeriod");
  if (!isComparableWeek(entry)) return <span aria-hidden="true" />;
  const changes = previous ? compareHistoryWeeks(entry, previous) : [];
  const first = changes[0];
  const text = previous ? t(first ?? "historyList.unchanged") : t("historyList.noPrevious");
  return <p className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">{text}</p>;
}

function HistoryDetails({
  entry,
  previous,
}: {
  readonly entry: HistoryEntry;
  readonly previous: HistoryEntry | undefined;
}) {
  const t = useTranslations("leadPeriod");
  const changes =
    previous && isComparableWeek(entry) ? compareHistoryWeeks(entry, previous).slice(1) : [];
  return (
    <>
      <HistoryAmounts entry={entry} />
      {changes.length > 0 ? (
        <p className="text-sm">{changes.map((key) => t(key)).join(" · ")}</p>
      ) : null}
      <HistoryTimeline entry={entry} />
    </>
  );
}

interface HistoryDetailsButtonProps {
  readonly entry: HistoryEntry;
  readonly expanded: boolean;
  readonly id: string;
  readonly onToggle: () => void;
}

function HistoryDetailsButton({ entry, expanded, id, onToggle }: HistoryDetailsButtonProps) {
  const t = useTranslations("leadPeriod");
  return (
    <button
      type="button"
      aria-label={t("historyList.detailsFor", { week: entry.weekLabel })}
      aria-expanded={expanded}
      aria-controls={id}
      className="col-start-2 min-h-11 min-w-11 justify-self-end text-sm text-[var(--color-muted-foreground)] underline md:col-start-auto"
      onClick={onToggle}
    >
      {t("historyList.details")}
    </button>
  );
}

function HistoryCard({
  entry,
  previous,
}: {
  readonly entry: HistoryEntry;
  readonly previous: HistoryEntry | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  return (
    <article aria-label={entry.weekLabel} className="card-surface min-w-0 px-3 py-2">
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <HistoryWeekLink entry={entry} />
        <HistoryHealth entry={entry} />
        <HistoryChange entry={entry} previous={previous} />
        <HistoryDetailsButton
          entry={entry}
          expanded={expanded}
          id={id}
          onToggle={() => {
            setExpanded(!expanded);
          }}
        />
      </div>
      <div id={id} hidden={!expanded} className="space-y-2 pt-2">
        <HistoryDetails entry={entry} previous={previous} />
      </div>
    </article>
  );
}

export function LeadHistoryList({
  entries,
  allEntries = entries,
}: LeadHistoryListProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  if (entries.length === 0) {
    return <EmptyState size="compact" title={t("historyList.empty")} />;
  }

  const previousWeeks = previousCompletedWeeks(allEntries);
  return (
    <RetainedDraftsHost>
      {(onView) => (
        <div className="grid grid-cols-1 gap-2">
          {entries.map((entry) => (
            <div key={entry.id} className="flex min-w-0 flex-col">
              <HistoryCard entry={entry} previous={previousWeeks.get(entry.id)} />
              <UnfinishedDraftsRow entry={entry} onView={onView} />
            </div>
          ))}
        </div>
      )}
    </RetainedDraftsHost>
  );
}
