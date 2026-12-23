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
  type ActivitySectionSlice,
  buildHeadActivityRecords,
  type HeadActivityRecords,
  isQuietActivity,
} from "../../model/head-activity-records";
import { ActivityRecordDetails, type ActivityReviewRow } from "./activity-record-details";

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
  return (
    <li className="rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)]/70 p-3">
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
        <div className="min-w-0">
          <span className="font-medium text-[var(--color-foreground)]">{card.activityName}</span>
          <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-[var(--color-muted-foreground)]">
            {card.tone !== null ? (
              <span className="font-semibold">{statusLabel(card.tone, "screen", locale)}</span>
            ) : null}
            <span className="[overflow-wrap:anywhere] hyphens-auto">
              {card.tone === null ? card.authorName : shortNameFromName(card.authorName)}
            </span>
          </p>
          {linkedNames ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {t("sh.pl", { names: linkedNames })}
            </p>
          ) : null}
        </div>
      </div>
      {card.note ? (
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{card.note}</p>
      ) : null}
      <ActivityRecordDetails card={card} review={review} Row={Row} />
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
      className="rounded-[var(--radius)] border border-[var(--card-surface-border)] bg-[var(--card-surface-gradient)] p-4 shadow-[0_1px_2px_var(--color-border-subtle)]"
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
