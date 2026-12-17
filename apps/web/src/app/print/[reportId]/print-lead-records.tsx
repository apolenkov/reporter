import type { CSSProperties, JSX } from "react";

import type { WeeklyProductReport } from "../../../features/report-sections";
import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import {
  ATTENTION_BG,
  DECISION_ACCENT,
  printStatusColor,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "./print-report-sections/print-report-theme";

interface PrintRecordCollections {
  readonly currentWeek: readonly WeeklyProductReport["currentWeek"][number][];
  readonly nextWeek: readonly WeeklyProductReport["nextWeek"][number][];
  readonly risks: readonly WeeklyProductReport["risks"][number][];
  readonly decisions: readonly WeeklyProductReport["decisions"][number][];
  readonly priorities?: readonly WeeklyProductReport["priorities"][number][];
}

interface RecordListProps {
  readonly report: PrintRecordCollections;
  readonly locale?: AppLocale;
}

type PrintItem = WeeklyProductReport["currentWeek"][number];

const RECORD_GROUP_STYLE: CSSProperties = { marginBottom: "6px" };
const RECORD_TITLE_STYLE: CSSProperties = {
  margin: "0 0 4px",
  fontSize: "11px",
  fontWeight: 600,
  color: TEXT_PRIMARY,
};
const RECORD_LIST_STYLE: CSSProperties = {
  margin: 0,
  paddingLeft: "16px",
  fontSize: "11px",
  lineHeight: "1.6",
  overflowWrap: "anywhere",
};

// Soft badge fills (text colors reuse printStatusColor where they match).
const BADGE_BG = {
  completed: "#d4e9e2",
  blocked: "#fde8e8",
  default: "#f0f0f0",
  atRisk: ATTENTION_BG,
  decision: "#e0e7ff",
} as const;
const BADGE_TEXT_AT_RISK = "#b45309";
const BADGE_TEXT_DECISION = DECISION_ACCENT;

const BADGE_BASE: CSSProperties = {
  fontSize: "9px",
  padding: "1px 4px",
  borderRadius: "4px",
};

function itemStatusLabel(status: PrintItem["status"], locale: AppLocale): string {
  const tCommon = createTranslatorFor(locale, "common");
  switch (status) {
    case "in-progress":
      return tCommon("progress.inProgress");
    case "completed":
      return tCommon("progress.done");
    case "blocked":
      return tCommon("statuses.blocked");
    case "at-risk":
      return tCommon("statuses.atRisk");
    case "planned":
      return tCommon("progress.planned");
    case "paused":
      return tCommon("progress.paused");
    case "postponed":
      return tCommon("progress.postponed");
  }
}

function auditTimestamp(occurredAt: string): string {
  return occurredAt.replace("T", " ").replace(/:\d{2}(?:\.\d+)?Z$/, " UTC");
}

function PrintItemOutcome({
  item,
  locale,
}: {
  readonly item: PrintItem;
  readonly locale: AppLocale;
}) {
  const t = createTranslatorFor(locale, "sitePrint");
  const events = item.outcomeHistory ?? [];
  if (!item.nextStepText && item.resolution == null && events.length === 0) return null;
  return (
    <div style={{ marginTop: "2px", color: TEXT_SECONDARY, fontSize: "10px" }}>
      {item.nextStepText ? (
        <div>{t("records.nextCommitment", { text: item.nextStepText })}</div>
      ) : null}
      {item.resolution ? (
        <div>{t("records.wontDo", { reason: item.resolution.reason })}</div>
      ) : null}
      {events.length > 0 ? (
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
      ) : null}
      {events.length === 0 && item.resolution ? (
        <div>
          {t("records.markedWontDoBy", {
            actor: item.resolution.actorName,
            time: auditTimestamp(item.resolution.occurredAt),
          })}
        </div>
      ) : null}
    </div>
  );
}

function workflowStatusBadgeStyle(status: string): CSSProperties {
  if (status === "completed") {
    return {
      ...BADGE_BASE,
      backgroundColor: BADGE_BG.completed,
      color: printStatusColor("on-track"),
    };
  }
  if (status === "blocked") {
    return {
      ...BADGE_BASE,
      backgroundColor: BADGE_BG.blocked,
      color: printStatusColor("blocked"),
    };
  }
  if (status === "at-risk") {
    return {
      ...BADGE_BASE,
      backgroundColor: BADGE_BG.atRisk,
      color: printStatusColor("at-risk"),
    };
  }
  return {
    ...BADGE_BASE,
    backgroundColor: BADGE_BG.default,
    color: TEXT_SECONDARY,
  };
}

function severityBadgeStyle(severity: string): CSSProperties {
  const blocked = severity === "blocked";
  return {
    ...BADGE_BASE,
    backgroundColor: blocked ? BADGE_BG.blocked : BADGE_BG.atRisk,
    color: blocked ? printStatusColor("blocked") : BADGE_TEXT_AT_RISK,
    fontWeight: 600,
  };
}

const DECISION_BADGE_STYLE: CSSProperties = {
  ...BADGE_BASE,
  backgroundColor: BADGE_BG.decision,
  color: BADGE_TEXT_DECISION,
  fontWeight: 600,
};

function PrintPriorityRank({
  item,
  locale,
}: {
  readonly item: PrintItem;
  readonly locale: AppLocale;
}) {
  const t = createTranslatorFor(locale, "sitePrint");
  return item.priorityRank == null ? null : (
    <span style={DECISION_BADGE_STYLE}>
      {t("records.priorityBadge", { rank: item.priorityRank })}
    </span>
  );
}

export function CurrentWeekRecords({ report, locale = "en" }: RecordListProps): JSX.Element | null {
  if (report.currentWeek.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div style={RECORD_GROUP_STYLE}>
      <h4 style={RECORD_TITLE_STYLE}>{t("records.currentWeek")}</h4>
      <ul style={RECORD_LIST_STYLE}>
        {report.currentWeek.map((item) => (
          <li key={item.id}>
            <span style={{ color: TEXT_SECONDARY, fontSize: "10px" }}>[{item.stageLead}]</span>{" "}
            {item.text} <PrintPriorityRank item={item} locale={locale} />{" "}
            {item.resolution ? null : (
              <span style={workflowStatusBadgeStyle(item.status)}>
                {itemStatusLabel(item.status, locale)}
              </span>
            )}
            <PrintItemOutcome item={item} locale={locale} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function NextWeekRecords({ report, locale = "en" }: RecordListProps): JSX.Element | null {
  if (report.nextWeek.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div style={RECORD_GROUP_STYLE}>
      <h4 style={RECORD_TITLE_STYLE}>{t("records.nextWeek")}</h4>
      <ul style={RECORD_LIST_STYLE}>
        {report.nextWeek.map((item) => (
          <li key={item.id}>
            <span style={{ color: TEXT_SECONDARY, fontSize: "10px" }}>[{item.stageLead}]</span>{" "}
            {item.text} <PrintPriorityRank item={item} locale={locale} />{" "}
            <span style={workflowStatusBadgeStyle(item.status)}>
              {itemStatusLabel(item.status, locale)}
            </span>
            <PrintItemOutcome item={item} locale={locale} />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RiskRecords({ report, locale = "en" }: RecordListProps): JSX.Element | null {
  if (report.risks.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div style={RECORD_GROUP_STYLE}>
      <h4 style={{ ...RECORD_TITLE_STYLE, color: printStatusColor("blocked") }}>
        {t("records.risksAndBlockers")}
      </h4>
      <ul style={RECORD_LIST_STYLE}>
        {report.risks.map((risk) => (
          <li key={risk.id}>
            <span style={severityBadgeStyle(risk.severity)}>{risk.badge}</span> {risk.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DecisionRecords({ report, locale = "en" }: RecordListProps): JSX.Element | null {
  if (report.decisions.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div style={RECORD_GROUP_STYLE}>
      <h4 style={RECORD_TITLE_STYLE}>{t("records.decisionsNeeded")}</h4>
      <ul style={RECORD_LIST_STYLE}>
        {report.decisions.map((decision) => (
          <li key={decision.id}>
            <span style={DECISION_BADGE_STYLE}>{decision.badge}</span> {decision.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PriorityRecords({ report, locale = "en" }: RecordListProps): JSX.Element | null {
  if (!report.priorities || report.priorities.length === 0) return null;
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <div style={RECORD_GROUP_STYLE}>
      <h4 style={RECORD_TITLE_STYLE}>{t("records.priorities")}</h4>
      <ol style={RECORD_LIST_STYLE}>
        {report.priorities.map((priority) => (
          <li key={priority.id} value={priority.rank}>
            {priority.text}
          </li>
        ))}
      </ol>
    </div>
  );
}
