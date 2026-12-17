import { shortNameFromName, trafficLightToCanonical } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { SlideStatusBadge } from "../../../../shared/ui/feedback/slide-status-badge";
import type {
  GridAuthor,
  GridPriorityCard,
  SlideGridModel,
} from "../../model/slide-grid-authors/slide-grid-model";
import { authorRoleLabel } from "../author-role-label";
import { SLIDE_AUTHOR_BADGE_CLASS } from "../slide-layout/slide-layout";
import { authorSlotBackground } from "./slide-article-rows";

type MetricKey = "metricCurrent" | "metricRisk" | "metricPriority";

function metric(
  count: number,
  testIdSuffix: "current" | "risk" | "priority",
  key: MetricKey,
  t: AppTranslator<"siteSlides">,
) {
  return (
    <span
      key={testIdSuffix}
      data-testid={`slide-metric-${testIdSuffix}`}
      className="whitespace-nowrap text-xs text-[var(--color-muted-foreground)]"
    >
      {t.rich(`header.${key}`, {
        count,
        num: (chunks) => (
          <span className="text-sm font-bold tabular-nums text-[var(--color-foreground)]">
            {chunks}
          </span>
        ),
      })}
    </span>
  );
}

// Slide header: worst-status pill, owner name, counters, and the "N of M
// products on track" chip (alert tint while N < M).
export function SlideGridHeader({
  ownerName,
  grid,
  heroControls,
  pageLabel,
}: {
  readonly ownerName: string;
  readonly grid: SlideGridModel;
  // Deck-owned controls (fullscreen, period picker) render at the end.
  readonly heroControls?: ReactNode | undefined;
  readonly pageLabel?: string | undefined;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  const short = grid.onTrack.on < grid.onTrack.total;
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-[var(--color-border-subtle)] pb-3">
      <SlideStatusBadge
        status={trafficLightToCanonical(grid.worstStatus)}
        labelVariant="worstPill"
      />
      <h2 className="min-w-0 max-w-full break-words text-xl font-semibold text-[var(--color-foreground)] sm:truncate">
        {ownerName}
      </h2>
      {pageLabel ? (
        <span className="max-w-full break-words text-sm font-semibold text-[var(--color-muted-foreground)]">
          {pageLabel}
        </span>
      ) : null}
      <span className="ml-auto flex max-w-full flex-wrap items-center gap-2">
        {metric(grid.counters.current, "current", "metricCurrent", t)}
        <span aria-hidden="true">·</span>
        {metric(grid.counters.risks, "risk", "metricRisk", t)}
        <span aria-hidden="true">·</span>
        {metric(grid.counters.priorities, "priority", "metricPriority", t)}
      </span>
      {grid.onTrack.total > 0 && (
        <span
          data-testid="slide-on-track-chip"
          className={`rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-semibold ${
            short
              ? "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]"
              : "bg-[var(--color-chip-on-track-bg)] text-[var(--color-chip-on-track-text)]"
          }`}
        >
          {t("header.onTrackChip", { on: grid.onTrack.on, total: grid.onTrack.total })}
        </span>
      )}
      {heroControls}
    </div>
  );
}

function PriorityAuthorBadge({
  author,
  showAuthorBadge,
}: {
  readonly author: GridAuthor | undefined;
  readonly showAuthorBadge: boolean;
}) {
  const t = useTranslations("siteSlides");
  if (!showAuthorBadge) return null;
  if (author === undefined) {
    const unknownAuthor = t("header.unknownAuthor");
    return (
      <span
        data-testid="slide-priority-author-badge"
        title={unknownAuthor}
        className={SLIDE_AUTHOR_BADGE_CLASS}
        style={{ background: "var(--color-muted)" }}
      >
        <span aria-hidden="true">?</span>
        <span className="sr-only">{unknownAuthor}</span>
      </span>
    );
  }
  return (
    <span
      data-testid="slide-priority-author-badge"
      title={author.name}
      className={SLIDE_AUTHOR_BADGE_CLASS}
      style={{ background: authorSlotBackground(author) }}
    >
      <span aria-hidden="true">{author.initials}</span>
      <span className="sr-only">{author.name}</span>
    </span>
  );
}

function PriorityCard({
  card,
  author,
  showAuthorBadge,
}: {
  readonly card: GridPriorityCard;
  readonly author: GridAuthor | undefined;
  readonly showAuthorBadge: boolean;
}) {
  const t = useTranslations("siteSlides");
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 rounded-[10px] border border-[var(--color-chip-at-risk-border)] bg-[var(--color-chip-at-risk-bg)] p-2.5 sm:w-auto sm:min-w-[180px] sm:max-w-[320px] sm:flex-1">
      <div className="flex items-start gap-1.5">
        {/* The rank badge uses the author's color when attribution is visible;
            Mine hides the selected owner, so its tint stays neutral. */}
        <span
          data-testid="slide-priority-rank-badge"
          className="inline-flex h-[18px] shrink-0 items-center rounded px-1 text-xs font-semibold text-[var(--color-foreground)]"
          style={
            author === undefined || !showAuthorBadge
              ? { background: "var(--color-priority-row-bg)" }
              : { background: authorSlotBackground(author) }
          }
        >
          {t("header.priorityBadge", { rank: card.rank })}
        </span>
        <span
          title={card.text}
          className="min-w-0 whitespace-normal break-words text-xs text-[var(--color-foreground)] sm:line-clamp-3"
        >
          {card.text}
        </span>
      </div>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="min-w-0 break-words text-xs text-[var(--color-muted-foreground)] sm:truncate">
          {card.productName}
        </span>
        <PriorityAuthorBadge author={author} showAuthorBadge={showAuthorBadge} />
      </div>
    </div>
  );
}

// Frameless row of priority cards — every own ranked item, ascending rank.
export function SlidePriorityStrip({
  grid,
  authorsById,
}: {
  readonly grid: SlideGridModel;
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
}): JSX.Element | null {
  if (grid.priorityStrip.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2" data-testid="slide-priority-strip">
      {grid.priorityStrip.map((card, index) => {
        const author = authorsById.get(card.authorId);
        return (
          <PriorityCard
            key={card.id ?? index}
            card={card}
            author={author}
            showAuthorBadge={grid.showOwnerMarks || author?.isOwner !== true}
          />
        );
      })}
    </div>
  );
}

// Footer legend: every author on the slide with initials badge, name and an
// optional role — the suffix is omitted entirely when the role is unknown.
export function SlideLegend({
  authors,
}: {
  readonly authors: readonly GridAuthor[];
}): JSX.Element | null {
  const locale = useAppLocale();
  if (authors.length === 0) return null;
  return (
    <div
      data-testid="slide-legend"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--color-border-subtle)] pt-2 text-xs text-[var(--color-muted-foreground)]"
    >
      {authors.map((author) => (
        <span key={author.id} className="inline-flex min-w-0 max-w-full items-center gap-1.5">
          <span
            className={SLIDE_AUTHOR_BADGE_CLASS}
            style={{ background: authorSlotBackground(author) }}
          >
            <span aria-hidden="true">{author.initials}</span>
            <span className="sr-only">{author.name}</span>
          </span>
          <span className="min-w-0 break-words">
            {shortNameFromName(author.name)}
            {author.role === undefined ? "" : ` · ${authorRoleLabel(author.role, locale)}`}
          </span>
        </span>
      ))}
    </div>
  );
}
