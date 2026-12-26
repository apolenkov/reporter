"use client";

import { type ReportSectionReadModel, shortNameFromName } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { figureScopeText } from "../../../../shared/lib/format/figure-scope";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { FoldedGroup } from "../../../../shared/ui/layout/folded-group";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import {
  ActivityRecordDetails,
  buildHeadActivityRecords,
  hasActivityEvents,
  type HeadActivityRecords,
} from "../../../report-sections";
import { type AccordionReviewContext, ReviewedRow } from "../../../review";
import { REPORT_ROW_GRID, StatusMark } from "../product/accordion-header";
import { isSubmittedSection } from "../weekly/weekly-report-content/weekly-report-page-helpers";
import { directionGist, groupDirections } from "./directions-model";
import { REPORT_CARD_CLASS } from "./product-list-card";
import { statusCountsText } from "./product-list-model";

const ROW_CLASS = "border-t border-[var(--color-border-subtle)] py-2.5";

function DirectionTitle({ card }: { readonly card: HeadActivityRecords }) {
  const gist = directionGist(card);
  return (
    <div className="col-start-1 min-w-0 text-sm [overflow-wrap:anywhere] md:col-start-2 md:row-start-1">
      <h3 className="inline text-sm font-semibold">
        <WholeWords text={card.activityName} />
      </h3>
      {gist === undefined ? null : (
        <>
          . <span>{gist}</span>
        </>
      )}
    </div>
  );
}

function DirectionRow({
  card,
  review,
  named,
}: {
  readonly card: HeadActivityRecords;
  readonly review: AccordionReviewContext | undefined;
  /** A lead's card is already headed by the name. */
  readonly named: boolean;
}) {
  const locale = useAppLocale();
  return (
    <li className={`${ROW_CLASS} ${REPORT_ROW_GRID}`}>
      <span className="col-start-1 flex min-w-0 md:row-start-1">
        {card.tone === null ? null : (
          <StatusMark status={card.tone} label={statusLabel(card.tone, "screen", locale)} />
        )}
      </span>
      <DirectionTitle card={card} />
      {named ? (
        <span className="col-start-1 min-w-0 text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] md:col-start-3 md:row-start-1 md:text-right">
          {shortNameFromName(card.authorName)}
        </span>
      ) : null}
      <ActivityRecordDetails card={card} review={review} Row={ReviewedRow} />
    </li>
  );
}

function namesOf(cards: readonly HeadActivityRecords[]): string {
  return cards.map((card) => card.activityName).join(", ");
}

function FoldedDirections({
  label,
  detail,
  cards,
  named,
}: {
  readonly named: boolean;
  readonly label: string;
  readonly detail?: string | undefined;
  readonly cards: readonly HeadActivityRecords[];
}) {
  return (
    <div className="border-t border-[var(--color-border-subtle)]">
      <FoldedGroup line label={label} detail={detail}>
        <ul>
          {cards.map((card) => (
            <DirectionRow key={card.key} card={card} review={undefined} named={named} />
          ))}
        </ul>
      </FoldedGroup>
    </div>
  );
}

function NoReasonDirections({
  cards,
  named,
}: {
  readonly cards: readonly HeadActivityRecords[];
  readonly named: boolean;
}) {
  const t = useTranslations("headReports");
  if (cards.length === 0) return null;
  const label = t("page.noReason", { count: cards.length });
  return (
    <>
      {/* A folded group stays off paper; the names must not. */}
      <p className="hidden text-compact print:block">{`${label} — ${namesOf(cards)}`}</p>
      <FoldedDirections named={named} label={label} detail={namesOf(cards)} cards={cards} />
    </>
  );
}

function DirectionGroupsList({
  cards,
  review,
  named,
}: {
  readonly cards: readonly HeadActivityRecords[];
  readonly review: AccordionReviewContext | undefined;
  readonly named: boolean;
}) {
  const t = useTranslations("headReports");
  const { events, noReason, quiet } = groupDirections(cards);
  return (
    <>
      <ul>
        {events.map((card) => (
          <DirectionRow key={card.key} card={card} review={review} named={named} />
        ))}
      </ul>
      <NoReasonDirections cards={noReason} named={named} />
      {quiet.length > 0 ? (
        <FoldedDirections
          named={named}
          label={t("page.noEvents", { count: quiet.length })}
          cards={quiet}
        />
      ) : null}
    </>
  );
}

interface DirectionsHeadingProps {
  readonly cards: readonly HeadActivityRecords[];
  readonly insideLead: boolean;
  readonly includesDrafts: boolean;
}

function DirectionsHeading({ cards, insideLead, includesDrafts }: DirectionsHeadingProps) {
  const t = useTranslations("headReports");
  const tc = useTranslations("common");
  const summary = statusCountsText(
    cards.flatMap(({ tone }) => (tone === null ? [] : [tone])),
    t,
    "page.directionsBlocked",
  );
  const Title = insideLead ? "p" : "h2";
  return (
    <div className="flex flex-wrap items-baseline gap-x-3 py-2">
      <Title className={insideLead ? "text-sm font-semibold" : "text-lg font-semibold"}>
        {t("page.directionsTitle", { count: cards.length })}
      </Title>
      <span className="text-compact text-[var(--color-muted-foreground)]">{summary}</span>
      <span className="text-compact text-[var(--color-muted-foreground)] first-letter:uppercase">
        {figureScopeText(includesDrafts, tc)}
      </span>
    </div>
  );
}

interface DirectionsCardProps {
  readonly sections: readonly ReportSectionReadModel[];
  readonly review: AccordionReviewContext | undefined;
  /** Set inside a lead's card: the list is a part of it, named after the lead. */
  readonly lead?: string | undefined;
}

/** The directions after the products: a line for each one with something to say. */
export function DirectionsCard({
  sections,
  review,
  lead,
}: DirectionsCardProps): JSX.Element | null {
  const t = useTranslations("headReports");
  const cards = buildHeadActivityRecords(sections, useAppLocale());
  if (cards.length === 0) return null;
  const counted = new Set(cards.map((card) => card.reportSectionId));
  const includesDrafts = sections.some(
    (section) => counted.has(section.reportSectionId) && !isSubmittedSection(section),
  );
  return (
    <section
      aria-label={lead === undefined ? undefined : t("page.directionsOf", { name: lead })}
      data-testid="activity-status-strip"
      data-print-empty={hasActivityEvents(cards) ? undefined : "true"}
      className={
        lead === undefined ? REPORT_CARD_CLASS : "border-t border-[var(--color-border-subtle)]"
      }
    >
      <DirectionsHeading
        cards={cards}
        insideLead={lead !== undefined}
        includesDrafts={includesDrafts}
      />
      <DirectionGroupsList cards={cards} review={review} named={lead === undefined} />
    </section>
  );
}
