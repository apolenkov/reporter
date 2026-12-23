"use client";

import { shortNameFromName } from "@weeklyreport/shared";
import { createElement, type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  statusIcon,
  statusIconClassName,
  statusLabel,
} from "../../../../shared/lib/status/status-presentation";
import { FoldedGroup } from "../../../../shared/ui/layout/folded-group";
import type { AccordionReviewContext } from "../../../review/index";
import {
  activityHasRecords,
  type ActivitySectionSlice,
  buildHeadActivityRecords,
  hasActivityEvents,
  type HeadActivityRecords,
  isQuietActivity,
} from "../../model/head-activity-records";
import { ActivityRecordDetails, type ActivityReviewRow } from "./activity-record-details";

function cardSecondLineClass(tone: HeadActivityRecords["tone"]): string {
  const base =
    "mt-1 grid min-w-0 grid-cols-1 gap-x-3 gap-y-1 md:mt-0.5 md:grid-cols-[minmax(0,1fr)_fit-content(50%)] md:items-start";
  return tone === null ? base : `${base} md:pl-[1.375rem]`;
}

function ActivityBodyCard({
  card,
  review,
  Row,
}: {
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow | undefined;
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const linkedNames = card.linkedProducts.join(", ");
  const hasRecords = activityHasRecords(card);
  const showSecondLine = Boolean(card.note) || hasRecords;
  const secondLineClass = cardSecondLineClass(card.tone);
  return (
    <li className="min-w-0 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)]/70 px-3 py-2.5">
      <div
        className={card.tone === null ? "min-w-0" : "grid grid-cols-[auto_minmax(0,1fr)] gap-x-2"}
      >
        {card.tone !== null ? (
          <span
            data-status-icon="true"
            aria-hidden="true"
            className={`mt-[0.15rem] inline-flex h-3.5 w-3.5 shrink-0 self-start ${statusIconClassName(card.tone)}`}
          >
            {createElement(statusIcon(card.tone, "product"), { className: "h-3.5 w-3.5" })}
          </span>
        ) : null}
        <div className="grid min-w-0 grid-cols-1 gap-x-3 gap-y-1 md:grid-cols-[minmax(0,1fr)_fit-content(45%)] md:items-start">
          <span
            data-part="direction-title"
            className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 md:col-start-1 md:row-start-1 md:self-baseline"
          >
            <span className="min-w-0 font-medium text-[var(--color-foreground)] [overflow-wrap:anywhere] hyphens-auto">
              {card.activityName}
            </span>
            {card.tone !== null ? (
              <span className="flex-shrink-0 whitespace-nowrap text-xs font-semibold text-[var(--color-muted-foreground)]">
                {statusLabel(card.tone, "screen", locale)}
              </span>
            ) : null}
          </span>
          <span
            data-part="direction-meta"
            className="flex min-w-0 max-w-full flex-wrap items-baseline gap-x-2 text-xs text-[var(--color-muted-foreground)] md:col-start-2 md:row-start-1 md:justify-end md:justify-self-end md:self-baseline md:text-right"
          >
            <span className="[overflow-wrap:anywhere] hyphens-auto">
              {card.tone === null ? card.authorName : shortNameFromName(card.authorName)}
            </span>
            {linkedNames ? (
              <span className="[overflow-wrap:anywhere] hyphens-auto">
                {t("sh.pl", { names: linkedNames })}
              </span>
            ) : null}
          </span>
        </div>
      </div>
      {showSecondLine ? (
        <div className={secondLineClass}>
          {card.note ? (
            <p
              data-part="direction-note"
              className="min-w-0 text-sm text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto md:col-start-1 md:row-start-1"
            >
              {card.note}
            </p>
          ) : null}
          <ActivityRecordDetails card={card} review={review} Row={Row} />
        </div>
      ) : null}
    </li>
  );
}

export function ActivityStatusStrip({
  sections,
  review,
  Row,
}: {
  readonly sections: readonly ActivitySectionSlice[];
  readonly review?: AccordionReviewContext | undefined;
  readonly Row?: ActivityReviewRow | undefined;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const cards = buildHeadActivityRecords(sections, locale);
  if (cards.length === 0) return null;
  const eventCards = cards.filter((card) => !isQuietActivity(card));
  const quietCards = cards.filter(isQuietActivity);

  return (
    <section
      aria-label={t("ov.ag")}
      data-testid="activity-status-strip"
      data-print-empty={hasActivityEvents(cards) ? undefined : "true"}
      className="rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--card-surface-gradient)] p-4 shadow-[0_0.0625rem_0.125rem_var(--color-border-subtle)]"
    >
      <h2 className="text-base font-semibold tracking-[-0.01em] text-[var(--color-primary)]">
        {t("sh.pa")}
      </h2>
      {eventCards.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {eventCards.map((card) => (
            <ActivityBodyCard key={card.key} card={card} review={review} Row={Row} />
          ))}
        </ul>
      ) : null}
      <QuietActivities cards={quietCards} review={review} Row={Row} />
    </section>
  );
}

function QuietActivities({
  cards,
  review,
  Row,
}: {
  readonly cards: readonly HeadActivityRecords[];
  readonly review: AccordionReviewContext | undefined;
  readonly Row: ActivityReviewRow | undefined;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (cards.length === 0) return null;
  return (
    <div className="mt-3">
      <FoldedGroup label={t("activitySummary.noEvents", { count: cards.length })}>
        <ul className="mt-2 space-y-2">
          {cards.map((card) => (
            <ActivityBodyCard key={card.key} card={card} review={review} Row={Row} />
          ))}
        </ul>
      </FoldedGroup>
    </div>
  );
}
