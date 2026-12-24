import type { JSX } from "react";

import type { WeeklyProductReport } from "../../../../features/report-sections";
import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { TEXT_SECONDARY } from "./print-report-theme";

type PrintItem = WeeklyProductReport["currentWeek"][number];

interface OutcomeProps {
  readonly item: PrintItem;
  readonly locale: AppLocale;
}

function auditTimestamp(occurredAt: string): string {
  return occurredAt.replace("T", " ").replace(/:\d{2}(?:\.\d+)?Z$/, " UTC");
}

function OutcomeSummary({ item, locale }: OutcomeProps) {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <>
      {item.nextStepText ? (
        <div>{t("records.nextCommitment", { text: item.nextStepText })}</div>
      ) : null}
      {item.resolution ? (
        <div>{t("records.wontDo", { reason: item.resolution.reason })}</div>
      ) : null}
    </>
  );
}

function OutcomeEvents({
  events,
  locale,
}: {
  readonly events: NonNullable<PrintItem["outcomeHistory"]>;
  readonly locale: AppLocale;
}) {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <ul style={{ margin: "2px 0 0", paddingLeft: "14px" }}>
      {events.map((event) => {
        const label = t(`records.outcomes.${event.outcome}`);
        const time = auditTimestamp(event.occurredAt);
        return (
          <li key={event.id}>
            {event.reason
              ? t("records.outcomeEventWithReason", {
                  label,
                  actor: event.actorName,
                  time,
                  reason: event.reason,
                })
              : t("records.outcomeEvent", { label, actor: event.actorName, time })}
          </li>
        );
      })}
    </ul>
  );
}

// Without recorded events the resolution itself names who closed the item and when.
function OutcomeAudit({ item, locale }: OutcomeProps) {
  const events = item.outcomeHistory ?? [];
  if (events.length > 0) return <OutcomeEvents events={events} locale={locale} />;
  if (!item.resolution) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div>
      {t("records.markedWontDoBy", {
        actor: item.resolution.actorName,
        time: auditTimestamp(item.resolution.occurredAt),
      })}
    </div>
  );
}

export function PrintItemOutcome({ item, locale }: OutcomeProps): JSX.Element | null {
  const hasEvents = (item.outcomeHistory ?? []).length > 0;
  if (!item.nextStepText && item.resolution == null && !hasEvents) return null;
  return (
    <div style={{ marginTop: "2px", color: TEXT_SECONDARY, fontSize: "10px" }}>
      <OutcomeSummary item={item} locale={locale} />
      <OutcomeAudit item={item} locale={locale} />
    </div>
  );
}
