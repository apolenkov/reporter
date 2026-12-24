import type { CSSProperties, JSX } from "react";

import type { AppLocale } from "../../../i18n/config";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import type { PrintActivityReport } from "./print-activity-projection";
import {
  CurrentWeekRecords,
  DecisionRecords,
  NextWeekRecords,
  RiskRecords,
} from "./print-lead-records";
import {
  BRAND_DARK_SURFACE,
  ON_BRAND_TEXT,
  printStatusColor,
  TEXT_PRIMARY,
  TEXT_SECONDARY,
} from "./print-report-sections/print-report-theme";

const HEADER_STYLE: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  marginBottom: "8px",
  paddingBottom: "4px",
  borderBottom: `2px solid ${printStatusColor("on-track")}`,
};

const NAME_STYLE: CSSProperties = {
  margin: 0,
  fontSize: "14px",
  fontWeight: 600,
  color: printStatusColor("on-track"),
  minWidth: 0,
  overflowWrap: "anywhere",
};

const STATUS_BADGE_STYLE: CSSProperties = {
  display: "inline-block",
  padding: "1px 8px",
  borderRadius: "50px",
  fontSize: "10px",
  fontWeight: 600,
  flexShrink: 0,
  whiteSpace: "nowrap",
  color: ON_BRAND_TEXT,
};

const CONTRIBUTORS_STYLE: CSSProperties = {
  minWidth: 0,
  fontSize: "11px",
  color: TEXT_SECONDARY,
  marginLeft: "auto",
  overflowWrap: "anywhere",
  textAlign: "right",
};

function ActivityHeader({
  report,
  locale,
}: {
  readonly report: PrintActivityReport;
  readonly locale: AppLocale;
}) {
  const contributorNames = report.contributors.map((contributor) => contributor.name).join(" · ");
  const backgroundColor =
    report.status === "empty" ? BRAND_DARK_SURFACE : printStatusColor(report.status);
  return (
    <div className="print-entity-header" style={HEADER_STYLE}>
      <h3 style={NAME_STYLE}>{report.name}</h3>
      <span style={{ ...STATUS_BADGE_STYLE, backgroundColor }}>
        {statusLabel(report.status, "print", locale)}
      </span>
      <span style={CONTRIBUTORS_STYLE}>{contributorNames}</span>
    </div>
  );
}

function PresentationBlock({
  presentation,
}: {
  readonly presentation: PrintActivityReport["presentations"][number];
}) {
  return (
    <div
      style={{
        marginBottom: "8px",
        fontSize: "11px",
        overflowWrap: "anywhere",
      }}
    >
      <div style={{ color: TEXT_PRIMARY }}>
        <strong>{presentation.title}</strong>
        <span style={{ color: TEXT_SECONDARY }}>
          {" · "}
          {presentation.authorName}
        </span>
      </div>
      {presentation.note ? <div style={{ color: TEXT_SECONDARY }}>{presentation.note}</div> : null}
    </div>
  );
}

export function PrintActivitySection({
  report,
  locale = "en",
}: {
  readonly report: PrintActivityReport;
  readonly locale?: AppLocale;
}): JSX.Element {
  return (
    <section style={{ marginBottom: "16px" }}>
      <ActivityHeader report={report} locale={locale} />
      {report.presentations.map((presentation) => (
        <PresentationBlock key={presentation.reportSectionId} presentation={presentation} />
      ))}
      <CurrentWeekRecords report={report} locale={locale} />
      <NextWeekRecords report={report} locale={locale} />
      <RiskRecords report={report} locale={locale} />
      <DecisionRecords report={report} locale={locale} />
    </section>
  );
}
