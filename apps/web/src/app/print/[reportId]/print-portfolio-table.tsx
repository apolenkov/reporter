import type { JSX } from "react";

import type { WeeklyPortfolioProduct } from "../../../features/report-sections";
import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { unbackedMarkText } from "../../../shared/lib/format/unbacked-mark";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import {
  BORDER_LIGHT,
  BRAND_DARK_SURFACE,
  ON_BRAND_TEXT,
  printStatusColor,
  TEXT_SECONDARY,
  TEXT_TERTIARY,
} from "./print-report-sections/print-report-theme";

type PortfolioRow = Pick<
  WeeklyPortfolioProduct,
  | "id"
  | "name"
  | "status"
  | "leads"
  | "currentWeekCount"
  | "nextWeekCount"
  | "riskCount"
  | "unbackedMark"
>;

interface PrintPortfolioTableProps {
  readonly products: readonly PortfolioRow[];
  readonly locale?: AppLocale;
}

// Fixed column widths below fit the longest Russian status and heading words.
const PORTFOLIO_HEAD_CENTERED_STYLE = {
  padding: "6px 8px",
  textAlign: "center",
} as const;
const PORTFOLIO_ROW_CENTERED_STYLE = {
  padding: "5px 8px",
  textAlign: "center",
} as const;

function PrintPortfolioHead({ locale }: { readonly locale: AppLocale }) {
  const t = createTranslatorFor(locale, "sitePrint");
  return (
    <thead>
      <tr
        style={{
          backgroundColor: BRAND_DARK_SURFACE,
          color: ON_BRAND_TEXT,
        }}
      >
        <th style={{ padding: "6px 8px", textAlign: "left" }}>{t("columns.product")}</th>
        <th style={{ ...PORTFOLIO_HEAD_CENTERED_STYLE, width: "112px" }}>{t("columns.status")}</th>
        <th style={{ padding: "6px 8px", textAlign: "left" }}>{t("columns.reporters")}</th>
        <th style={{ ...PORTFOLIO_HEAD_CENTERED_STYLE, width: "60px" }}>{t("columns.thisWeek")}</th>
        <th style={{ ...PORTFOLIO_HEAD_CENTERED_STYLE, width: "84px" }}>{t("columns.nextWeek")}</th>
        <th style={{ ...PORTFOLIO_HEAD_CENTERED_STYLE, width: "56px" }}>{t("columns.risks")}</th>
      </tr>
    </thead>
  );
}

interface PrintPortfolioRowProps {
  readonly product: PortfolioRow;
  readonly locale: AppLocale;
}

const PORTFOLIO_STATUS_PILL_STYLE = {
  display: "inline-block",
  padding: "2px 8px",
  whiteSpace: "nowrap",
  borderRadius: "50px",
  fontSize: "10px",
  fontWeight: 600,
  color: ON_BRAND_TEXT,
} as const;

function PrintPortfolioStatusCell({ product, locale }: PrintPortfolioRowProps) {
  return (
    <td style={PORTFOLIO_ROW_CENTERED_STYLE}>
      <span
        style={{
          ...PORTFOLIO_STATUS_PILL_STYLE,
          backgroundColor: printStatusColor(product.status),
        }}
      >
        {statusLabel(product.status, "print", locale)}
      </span>
      {product.unbackedMark ? (
        <span style={{ display: "block", marginTop: "2px", fontSize: "9px" }}>
          {unbackedMarkText(product.unbackedMark, locale)}
        </span>
      ) : null}
    </td>
  );
}

function PrintPortfolioRiskCell({ count }: { readonly count: number }) {
  return (
    <td style={PORTFOLIO_ROW_CENTERED_STYLE}>
      <span
        style={
          count > 0
            ? { color: printStatusColor("blocked"), fontWeight: 600 }
            : { color: TEXT_TERTIARY }
        }
      >
        {count}
      </span>
    </td>
  );
}

function PrintPortfolioRow({ product, locale }: PrintPortfolioRowProps) {
  return (
    <tr style={{ borderBottom: BORDER_LIGHT }}>
      <td
        style={{
          padding: "5px 8px",
          fontWeight: 600,
          overflowWrap: "anywhere",
        }}
      >
        {product.name}
      </td>
      <PrintPortfolioStatusCell product={product} locale={locale} />
      <td
        style={{
          padding: "5px 8px",
          color: TEXT_SECONDARY,
          overflowWrap: "anywhere",
        }}
      >
        {product.leads}
      </td>
      <td style={PORTFOLIO_ROW_CENTERED_STYLE}>{product.currentWeekCount}</td>
      <td style={PORTFOLIO_ROW_CENTERED_STYLE}>{product.nextWeekCount}</td>
      <PrintPortfolioRiskCell count={product.riskCount} />
    </tr>
  );
}

export function PrintPortfolioTable({
  products,
  locale = "en",
}: PrintPortfolioTableProps): JSX.Element {
  // Print-only table: it keeps inline print geometry instead of the interactive
  // scroll region that the shared Table adds on screen.
  return (
    <table
      style={{
        width: "100%",
        tableLayout: "fixed",
        borderCollapse: "collapse",
        fontSize: "11px",
        lineHeight: "1.4",
      }}
    >
      <PrintPortfolioHead locale={locale} />
      <tbody>
        {products.map((product) => (
          <PrintPortfolioRow key={product.id} product={product} locale={locale} />
        ))}
      </tbody>
    </table>
  );
}
