import type { FocusEvent, JSX, ReactNode } from "react";

import { useTranslations } from "../../../i18n/provider";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
import { HistorySummaryFrame } from "./traffic-light-history-summary";
import { useTableOverflow } from "./trends/use-table-overflow";

// A status badge is an atomic pill: its word never wraps and never breaks, so
// on a phone the data column grows to fit it instead. `9rem` holds the longest
// screen label ("Blocked" in Russian, thirteen letters) with its glyph, gap and
// padding whole, and the table scrolls horizontally rather than the badge
// overlapping the next cell.
export const MIN_STATUS_COL_REM = 9;

// Every Trends table shares one fixed grid: a sticky name column, equal data
// columns and narrow gap columns. Below `sm` the table keeps its minimum width
// and scrolls inside its own wrapper, which is positioned so that the words for
// screen readers scroll with their cells instead of widening the page.
const TABLE_CLASS = [
  "w-full table-fixed border-collapse text-sm",
  // Dates in the headings are text: a tabular "1" reads as "1 4".
  "[&_td]:tabular-nums",
  "[--analytics-first-col:min(7.5rem,48cqw)] sm:[--analytics-first-col:min(12rem,48cqw)] lg:[--analytics-first-col:16rem]",
  // Below `sm` every data column keeps the badge-fit width above. The badge
  // is one unbroken pill from `sm` on (`sm:whitespace-nowrap`), so `sm` keeps
  // the same minimum and only `lg` widens past it. The widths are written out
  // in full: Tailwind's scanner reads class names as literal text, so a value
  // interpolated into the string would never reach the CSS and the columns
  // would lose their width. Keep these in step with `MIN_STATUS_COL_REM`.
  "[--analytics-data-col:9rem] sm:[--analytics-data-col:9rem] lg:[--analytics-data-col:9.5rem]",
  // History adds a change label beside the latest badge from sm onwards.
  "sm:[--analytics-change-col:18rem]",
  "[--analytics-gap-col:1.25rem] sm:[--analytics-gap-col:4.5rem]",
  "[&_tr]:border-b [&_tr]:border-[var(--color-border)]",
  "[&_tbody_tr:last-child]:border-b-0",
].join(" ");
const STICKY =
  "sticky left-0 whitespace-normal break-words bg-[var(--color-background)] px-1 py-2 text-left sm:px-3 shadow-[0.0625rem_0_0_var(--color-border)]";

/** The badge stays one atomic pill; below `sm` the cell may still wrap after
 * it (the change marker falls to a second line), never inside the label. */
export const STATUS_CELL_CLASS = "max-sm:break-words sm:whitespace-nowrap";

export type AnalyticsColumnKind = "data" | "gap" | "change";

// The trends window spans a year, so the table can outgrow the card at any
// width: hide the hint only where this many columns still fit.
const MAX_COLUMNS_FITTING_AT_MD = 3;
const MAX_COLUMNS_FITTING_AT_XL = 6;

function scrollHintVisibility(columns: readonly AnalyticsColumnKind[]): string {
  // At md and xl the 18rem change column takes more than one data slot.
  // With it, two weeks fit at md and five at xl.
  const slots = columns.length + (columns.includes("change") ? 1 : 0);
  if (slots <= MAX_COLUMNS_FITTING_AT_MD) return "md:hidden";
  return slots <= MAX_COLUMNS_FITTING_AT_XL ? "xl:hidden" : "";
}

function columnMinWidth(columns: readonly AnalyticsColumnKind[]): string {
  const dataColumns = columns.filter((column) => column === "data").length;
  const gapColumns = columns.filter((column) => column === "gap").length;
  const changePart = columns.includes("change")
    ? " + var(--analytics-change-col, var(--analytics-data-col))"
    : "";
  const gapPart = gapColumns > 0 ? ` + ${String(gapColumns)} * var(--analytics-gap-col)` : "";
  return `calc(var(--analytics-first-col) + ${String(dataColumns)} * var(--analytics-data-col)${changePart}${gapPart})`;
}

// Skeleton uses the same table grid and column variables as loaded tables so
// the card does not change its geometry when data arrives.
const SKELETON_COLUMN_KINDS: readonly AnalyticsColumnKind[] = ["data", "data", "data", "data"];
const SKELETON_ROW_KEYS = ["r1", "r2", "r3", "r4", "r5"] as const;

function SkeletonBar({ className = "w-full" }: { readonly className?: string }): JSX.Element {
  return <span aria-hidden="true" className={`block h-3.5 rounded-md bg-muted/50 ${className}`} />;
}

function SkeletonColumns() {
  return (
    <colgroup>
      <col className="w-[var(--analytics-first-col)]" />
      {SKELETON_COLUMN_KINDS.map((_, index) => (
        <col key={`skeleton-column-${String(index)}`} />
      ))}
    </colgroup>
  );
}

function SkeletonHead() {
  return (
    <thead>
      <tr className="border-b border-[var(--color-border)]">
        <th scope="col" className={`${STICKY} z-20`}>
          <SkeletonBar className="w-2/3" />
        </th>
        {SKELETON_COLUMN_KINDS.map((_, index) => (
          <th key={`skeleton-head-${String(index)}`} scope="col" className="px-1 py-2 sm:px-3">
            <SkeletonBar className="w-4/5" />
          </th>
        ))}
      </tr>
    </thead>
  );
}

function SkeletonRows() {
  return (
    <tbody>
      {SKELETON_ROW_KEYS.map((key) => (
        <tr key={key} className="border-b border-[var(--color-border)] last:border-b-0">
          <th scope="row" className={`${STICKY} z-10`}>
            <SkeletonBar className="w-3/4" />
          </th>
          {SKELETON_COLUMN_KINDS.map((_, index) => (
            <td key={`${key}-cell-${String(index)}`} className="px-1 py-2 sm:px-3">
              <SkeletonBar className="w-1/2" />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

function SummarySkeleton(): JSX.Element {
  return (
    <HistorySummaryFrame>
      <span aria-hidden="true" className="block h-5 w-3/4 max-w-full rounded-md bg-muted/50" />
      <span aria-hidden="true" className="block h-5 w-1/2 max-w-full rounded-md bg-muted/50" />
      <span aria-hidden="true" className="block h-5 w-2/3 max-w-full rounded-md bg-muted/50" />
      <span aria-hidden="true" className="block h-5 w-full rounded-md bg-muted/50" />
    </HistorySummaryFrame>
  );
}

function ScrollHintSkeleton({ className }: { readonly className: string }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className={`mt-2 block h-4 w-40 max-w-full rounded-md bg-muted/50 ${className}`}
    />
  );
}

export function AnalyticsTableSkeleton({
  label,
  summary = false,
  hintClassName,
}: {
  readonly label: string;
  readonly summary?: boolean | JSX.Element | undefined;
  readonly hintClassName?: string | undefined;
}): JSX.Element {
  return (
    <div
      aria-label={label}
      className="w-full min-w-0 max-w-full animate-pulse overflow-hidden rounded-md bg-[var(--color-background)] @container motion-reduce:animate-none"
      role="status"
    >
      {summary === true ? <SummarySkeleton /> : summary}
      <table
        aria-hidden="true"
        className={TABLE_CLASS}
        style={{ minWidth: columnMinWidth(SKELETON_COLUMN_KINDS) }}
      >
        <SkeletonColumns />
        <SkeletonHead />
        <SkeletonRows />
      </table>
      {hintClassName === undefined ? null : <ScrollHintSkeleton className={hintClassName} />}
    </div>
  );
}

const COLUMN_WIDTH: Record<AnalyticsColumnKind, string | undefined> = {
  change: "sm:w-[var(--analytics-change-col)]",
  data: undefined,
  gap: "w-[var(--analytics-gap-col)]",
};

function TableColumns({ columns }: { readonly columns: readonly AnalyticsColumnKind[] }) {
  return (
    <colgroup>
      <col className="w-[var(--analytics-first-col)]" />
      {columns.map((column, index) => (
        <col key={`column-${String(index)}`} className={COLUMN_WIDTH[column]} />
      ))}
    </colgroup>
  );
}

function ScrollHint({
  headingId,
  visibility,
}: {
  readonly headingId: string;
  readonly visibility: string;
}) {
  const t = useTranslations("headDashboard");
  return (
    <p
      id={`${headingId}-scroll-hint`}
      className={`mt-2 flex items-center gap-1 text-xs text-muted-foreground ${visibility}`}
    >
      <span aria-hidden="true">↔</span> {t("trends.scrollHint")}
    </p>
  );
}

// Native focus scrolling does not account for the overlapping sticky name cell.
function keepFocusedLinkVisible(event: FocusEvent<HTMLDivElement>): void {
  const link = event.target;
  if (!(link instanceof HTMLAnchorElement)) return;
  const sticky = link.closest("tr")?.querySelector("th");
  if (!sticky || sticky.contains(link)) return;
  const viewport = event.currentTarget;
  const bounds = viewport.getBoundingClientRect();
  const left = Math.max(bounds.left + viewport.clientLeft, sticky.getBoundingClientRect().right);
  const right = bounds.left + viewport.clientLeft + viewport.clientWidth;
  const linkBounds = link.getBoundingClientRect();
  const delta =
    linkBounds.left < left || linkBounds.width > right - left
      ? linkBounds.left - left
      : Math.max(linkBounds.right - right, 0);
  if (delta !== 0) viewport.scrollBy({ left: delta, behavior: "instant" });
}

interface AnalyticsTableProps {
  readonly headingId: string;
  readonly caption: string;
  readonly columns: readonly AnalyticsColumnKind[];
  readonly children: ReactNode;
  readonly showScrollHint: boolean;
}

export function AnalyticsTable(props: AnalyticsTableProps): JSX.Element {
  const { headingId, caption, columns, children, showScrollHint } = props;
  const { ref, overflow } = useTableOverflow();
  const hint = showScrollHint && overflow !== false;
  const visibility = overflow ? "" : scrollHintVisibility(columns);
  return (
    <>
      <div
        className="relative w-full min-w-0 max-w-full overflow-x-auto rounded-md bg-[var(--color-background)] @container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1"
        ref={ref}
        tabIndex={0}
        onFocus={keepFocusedLinkVisible}
        role="region"
        aria-labelledby={headingId}
        aria-describedby={hint ? `${headingId}-scroll-hint` : undefined}
      >
        <table className={TABLE_CLASS} style={{ minWidth: columnMinWidth(columns) }}>
          <caption className="sr-only">{caption}</caption>
          <TableColumns columns={columns} />
          {children}
        </table>
      </div>
      {hint && <ScrollHint headingId={headingId} visibility={visibility} />}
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

export function StickyRowHeader({ children }: { readonly children: string }): JSX.Element {
  return (
    <th scope="row" className={`${STICKY} z-10 font-medium`}>
      <WholeWords text={children} />
    </th>
  );
}

export function ColumnHeader({
  children,
  className = "",
  numeric = false,
  ariaLabel,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly numeric?: boolean;
  readonly ariaLabel?: string | undefined;
}): JSX.Element {
  return (
    <th
      scope="col"
      aria-label={ariaLabel}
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
