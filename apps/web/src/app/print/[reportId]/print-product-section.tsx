import type { CSSProperties, JSX } from "react";

import type { WeeklyProductReport } from "../../../features/report-sections";
import type { AppLocale } from "../../../i18n/config";
import { unbackedMarkText } from "../../../shared/lib/format/unbacked-mark";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import {
  CurrentWeekRecords,
  DecisionRecords,
  NextWeekRecords,
  PriorityRecords,
  RiskRecords,
} from "./print-lead-records";
import {
  ATTENTION_BG,
  BRAND_DARK_SURFACE,
  ON_BRAND_TEXT,
  printStatusColor,
  TEXT_SECONDARY,
} from "./print-report-sections/print-report-theme";

interface PrintProductSectionProps {
  readonly report: WeeklyProductReport;
  readonly locale?: AppLocale;
}

// Brand green for product chrome (same as printStatusColor("on-track")).
const PRODUCT_BRAND_GREEN = printStatusColor("on-track");

const PRODUCT_HEADER_STYLE: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "8px",
  marginBottom: "8px",
  paddingBottom: "4px",
  borderBottom: `2px solid ${PRODUCT_BRAND_GREEN}`,
};
const PRODUCT_INITIALS_STYLE: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
  width: "28px",
  height: "28px",
  borderRadius: "50%",
  backgroundColor: BRAND_DARK_SURFACE,
  color: ON_BRAND_TEXT,
  fontSize: "11px",
  fontWeight: 600,
};

const PRODUCT_NAME_STYLE: CSSProperties = {
  margin: 0,
  fontSize: "14px",
  fontWeight: 600,
  color: PRODUCT_BRAND_GREEN,
  minWidth: 0,
  overflowWrap: "anywhere",
};
const PRODUCT_STATUS_STYLE: CSSProperties = {
  display: "inline-block",
  padding: "1px 8px",
  borderRadius: "50px",
  fontSize: "10px",
  fontWeight: 600,
  flexShrink: 0,
  whiteSpace: "nowrap",
  color: ON_BRAND_TEXT,
};
const PRODUCT_UNBACKED_STYLE: CSSProperties = {
  fontSize: "10px",
  fontWeight: 600,
  overflowWrap: "anywhere",
};
const PRODUCT_LEADS_STYLE: CSSProperties = {
  minWidth: 0,
  marginLeft: "auto",
  overflowWrap: "anywhere",
  textAlign: "right",
  fontSize: "11px",
  color: TEXT_SECONDARY,
};

function PrintProductHeader({ report, locale = "en" }: PrintProductSectionProps) {
  const backgroundColor = printStatusColor(report.status);
  return (
    <div className="print-entity-header" style={PRODUCT_HEADER_STYLE}>
      <span style={PRODUCT_INITIALS_STYLE}>{report.initials}</span>
      <h3 style={PRODUCT_NAME_STYLE}>{report.name}</h3>
      <span style={{ ...PRODUCT_STATUS_STYLE, backgroundColor }}>
        {statusLabel(report.status, "print", locale)}
      </span>
      {report.unbackedMark ? (
        <span style={PRODUCT_UNBACKED_STYLE}>{unbackedMarkText(report.unbackedMark, locale)}</span>
      ) : null}
      <span style={PRODUCT_LEADS_STYLE}>{report.leads}</span>
    </div>
  );
}

function PrintNeedsAttention({ report }: PrintProductSectionProps) {
  if (!report.needsAttention) return null;
  // ProductAttention carries severity alongside its explanatory text; a
  // missing severity is invalid at the projection boundary.
  return (
    <div
      style={{
        padding: "6px 10px",
        marginBottom: "8px",
        borderLeft: `3px solid ${printStatusColor(report.needsAttentionSeverity)}`,
        backgroundColor: ATTENTION_BG,
        fontSize: "11px",
        overflowWrap: "anywhere",
      }}
    >
      {report.needsAttention}
    </div>
  );
}

export function PrintProductSection({
  report,
  locale = "en",
}: PrintProductSectionProps): JSX.Element {
  return (
    <section style={{ marginBottom: "16px" }}>
      <PrintProductHeader report={report} locale={locale} />
      {report.weeklyNote && <p>{report.weeklyNote}</p>}
      <PrintNeedsAttention report={report} locale={locale} />
      <CurrentWeekRecords report={report} locale={locale} />
      <NextWeekRecords report={report} locale={locale} />
      <RiskRecords report={report} locale={locale} />
      <DecisionRecords report={report} locale={locale} />
      <PriorityRecords report={report} locale={locale} />
    </section>
  );
}
