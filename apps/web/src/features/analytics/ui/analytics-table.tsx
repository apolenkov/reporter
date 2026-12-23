import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

// Every Trends table shares one fixed grid: a sticky name column, equal data
// columns and narrow gap columns. Below `sm` the table keeps its minimum width
// and scrolls inside its own wrapper, which is positioned so that the words for
// screen readers scroll with their cells instead of widening the page.
const TABLE_CLASS = [
  "w-full table-fixed border-collapse text-sm",
  // Dates in the headings are text: a tabular "1" reads as "1 4".
  "[&_td]:tabular-nums",
  "[--analytics-first-col:min(4.5rem,45cqw)] sm:[--analytics-first-col:16rem]",
  "[--analytics-data-col:7.25rem] sm:[--analytics-data-col:7.5rem] lg:[--analytics-data-col:9.5rem]",
  "[--analytics-gap-col:1.25rem] sm:[--analytics-gap-col:4.5rem]",
  "[&_tr]:border-b [&_tr]:border-[var(--color-border)]",
  "[&_tbody_tr:last-child]:border-b-0",
].join(" ");
const STICKY =
  "sticky left-0 whitespace-normal break-words hyphens-auto bg-[var(--color-background)] px-1.5 py-2 text-left sm:px-3 shadow-[1px_0_0_var(--color-border)]";

export type AnalyticsColumnKind = "data" | "gap";

// The trends window spans a year, so the table can outgrow the card at any
// width: hide the hint only where this many columns still fit.
const MAX_COLUMNS_FITTING_AT_MD = 3;
const MAX_COLUMNS_FITTING_AT_XL = 6;

function scrollHintVisibility(columns: number): string {
  if (columns <= MAX_COLUMNS_FITTING_AT_MD) return "md:hidden";
  return columns <= MAX_COLUMNS_FITTING_AT_XL ? "xl:hidden" : "";
}

function columnMinWidth(columns: readonly AnalyticsColumnKind[]): string {
  const dataColumns = columns.filter((column) => column === "data").length;
  const gapColumns = columns.length - dataColumns;
  const gapPart = gapColumns > 0 ? ` + ${String(gapColumns)} * var(--analytics-gap-col)` : "";
  return `calc(var(--analytics-first-col) + ${String(dataColumns)} * var(--analytics-data-col)${gapPart})`;
}

export function AnalyticsTable({
  headingId,
  caption,
  columns,
  children,
  showScrollHint,
}: {
  readonly headingId: string;
  readonly caption: string;
  readonly columns: readonly AnalyticsColumnKind[];
  readonly children: ReactNode;
  readonly showScrollHint: boolean;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <>
      <div
        className="relative w-full min-w-0 max-w-full overflow-x-auto rounded-md bg-[var(--color-background)] @container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1"
        tabIndex={0}
        role="region"
        aria-labelledby={headingId}
        aria-describedby={showScrollHint ? `${headingId}-scroll-hint` : undefined}
      >
        <table className={TABLE_CLASS} style={{ minWidth: columnMinWidth(columns) }}>
          <caption className="sr-only">{caption}</caption>
          <colgroup>
            <col className="w-[var(--analytics-first-col)]" />
            {columns.map((column, index) => (
              <col
                key={`column-${String(index)}`}
                className={column === "gap" ? "w-[var(--analytics-gap-col)]" : undefined}
              />
            ))}
          </colgroup>
          {children}
        </table>
      </div>
      {showScrollHint ? (
        <p
          id={`${headingId}-scroll-hint`}
          className={`mt-2 flex items-center gap-1 text-xs text-muted-foreground ${scrollHintVisibility(columns.length)}`}
        >
          <span aria-hidden="true">↔</span> {t("trends.scrollHint")}
        </p>
      ) : null}
    </>
  );
}

export function StickyColumnHeader({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <th scope="col" className={`${STICKY} z-20 font-semibold`}>
      {children}
    </th>
  );
}

// A hyphenated word stays on one line while it fits; the inline-block only
// wraps inside itself when the cell is narrower than the whole word.
function keepHyphenatedWordsTogether(name: string): ReactNode[] {
  return [...name.matchAll(/\S+|\s+/g)].map(({ 0: token, index }) =>
    token.includes("-") ? (
      <span key={index} className="inline-block max-w-full break-words">
        {token}
      </span>
    ) : (
      token
    ),
  );
}

export function StickyRowHeader({ children }: { readonly children: string }): JSX.Element {
  return (
    <th scope="row" className={`${STICKY} z-10 font-medium`}>
      {keepHyphenatedWordsTogether(children)}
    </th>
  );
}

export function ColumnHeader({
  children,
  className = "",
  numeric = false,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly numeric?: boolean;
}): JSX.Element {
  return (
    <th
      scope="col"
      className={`px-1 py-2 font-semibold sm:px-3 lg:whitespace-nowrap ${numeric ? "text-right" : "text-left"} ${className}`}
    >
      {children}
    </th>
  );
}

export function DataCell({
  children,
  className = "",
  numeric = false,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly numeric?: boolean;
}): JSX.Element {
  return (
    <td className={`px-1 py-2 sm:px-3 ${numeric ? "text-right" : ""} ${className}`}>{children}</td>
  );
}

// Hatched, narrow column between published periods that leave a week uncovered.
// On a phone the heading turns sideways and the cells keep the word for screen
// readers only, so two whole weeks still fit next to it.
export function GapColumnHeader(): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <th
      scope="col"
      className="analytics-gap-column px-1 py-2 text-left text-xs font-semibold text-muted-foreground"
    >
      <span className="max-sm:[writing-mode:vertical-rl]">{t("trends.noReports")}</span>
    </th>
  );
}

export function GapCell(): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <td className="analytics-gap-column px-1 py-2 align-top text-xs text-muted-foreground">
      <span className="sr-only">{t("trends.noReports")}</span>
    </td>
  );
}
