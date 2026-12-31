import { CANONICAL_STATUS_PRECEDENCE, hasVisibleText } from "@weeklyreport/shared";

import type { AppTranslator } from "../../../../i18n/provider";
import {
  reportHasContent,
  type WeeklyPortfolioProduct,
  type WeeklyProductReport,
  type WeeklyProductStatus,
} from "../../../report-sections";

export interface ProductListRow {
  readonly id: string;
  /** What the opened section shows. */
  readonly report: WeeklyProductReport;
  /** What the closed row says: a drafted status reads with the drafted reason. */
  readonly headline: WeeklyProductReport;
  /** The status and the line come from drafts; this says so. */
  readonly draftNote: string | undefined;
  /** Nothing submitted to quote and no trouble to explain: the row says the note alone. */
  readonly noteOnly?: boolean | undefined;
  /** The product has no submitted section to open: opening it shows all sections. */
  readonly draftOnly: boolean;
}

/** A product with no record of the week: named in one line, opened on request. */
export interface QuietProduct {
  readonly id: string;
  readonly name: string;
  readonly status: WeeklyProductStatus;
  readonly otherGroup: boolean;
  /** Present when there is still something to open: a mark or an attention note. */
  readonly row: ProductListRow | undefined;
}

export interface ProductListModel {
  readonly rows: readonly ProductListRow[];
  readonly quiet: readonly QuietProduct[];
  readonly total: number;
  readonly unbackedCount: number;
}

function hasRecords(report: WeeklyProductReport): boolean {
  if (report.weeklyNote && hasVisibleText(report.weeklyNote)) return true;
  return [
    report.currentWeek,
    report.nextWeek,
    report.risks,
    report.decisions,
    report.priorities,
  ].some((records) => records.length > 0);
}

// A mark comes from any section, drafts included, as the dashboard counts it.
function rowOf(
  full: WeeklyProductReport,
  shown: WeeklyProductReport | undefined,
  draftNote: string | undefined,
): ProductListRow {
  const own = shown ?? full;
  const report =
    full.unbackedMark !== undefined && own.unbackedMark === undefined
      ? { ...own, unbackedMark: full.unbackedMark }
      : own;
  return {
    id: full.id,
    report,
    ...headlineOf(full, report, draftNote),
    draftNote,
    draftOnly: shown === undefined,
  };
}

// Draft text is quoted only where it explains a blocked or at-risk status. Otherwise the
// row keeps the drafted status over what was submitted, so no draft work shows early.
function headlineOf(
  full: WeeklyProductReport,
  report: WeeklyProductReport,
  draftNote: string | undefined,
): Pick<ProductListRow, "headline" | "noteOnly"> {
  if (draftNote === undefined) return { headline: report };
  if (full.status === "blocked" || full.status === "at-risk") return { headline: full };
  const { status, statusLabel } = full;
  return { headline: { ...report, status, statusLabel }, noteOnly: report === full };
}

// A product is known by its portfolio entry or, without one, by its report.
function quietProductOf(
  entry: WeeklyPortfolioProduct | undefined,
  report: WeeklyProductReport | undefined,
  build: (full: WeeklyProductReport) => ProductListRow,
): QuietProduct[] {
  const known = entry ?? report;
  if (!known) return [];
  const row = report && reportHasContent(report) ? build(report) : undefined;
  const { id, name, status } = known;
  return [{ id, name, status, otherGroup: entry?.ownerNote !== undefined, row }];
}

/** One list over every product of the report, in the report's severity order. */
export function buildProductList(input: {
  readonly portfolio: readonly WeeklyPortfolioProduct[];
  readonly allProducts: readonly WeeklyProductReport[];
  readonly shownProducts: readonly WeeklyProductReport[];
}): ProductListModel {
  const entries = new Map(input.portfolio.map((entry) => [entry.id, entry]));
  const shown = new Map(input.shownProducts.map((report) => [report.id, report]));
  const build = (full: WeeklyProductReport) =>
    rowOf(full, shown.get(full.id), entries.get(full.id)?.draftNote);
  const rows = input.allProducts.filter(hasRecords).map(build);
  const listed = new Set(rows.map(({ id }) => id));
  const full = new Map(input.allProducts.map((report) => [report.id, report]));
  const quietIds = new Set([...input.portfolio, ...input.allProducts].map(({ id }) => id));
  const quiet = [...quietIds]
    .filter((id) => !listed.has(id))
    .flatMap((id) => quietProductOf(entries.get(id), full.get(id), build));
  return {
    rows,
    quiet,
    total: rows.length + quiet.length,
    unbackedCount: input.allProducts.filter(({ unbackedMark }) => unbackedMark !== undefined)
      .length,
  };
}

export interface StatusCount {
  readonly status: WeeklyProductStatus;
  readonly count: number;
}

/** How many entries hold each status, worst first; a status nobody holds is left out. */
export function countStatuses(statuses: readonly WeeklyProductStatus[]): readonly StatusCount[] {
  return [...new Set(statuses)]
    .toSorted((a, b) => CANONICAL_STATUS_PRECEDENCE[b] - CANONICAL_STATUS_PRECEDENCE[a])
    .map((status) => ({ status, count: statuses.filter((other) => other === status).length }));
}

const COUNT_KEYS = {
  blocked: "page.countBlocked",
  "at-risk": "page.countAtRisk",
  "on-track": "page.countOnTrack",
  empty: "page.countEmpty",
} as const;

/** "1 blocked, 5 at risk, 4 on track": the statuses of a list in one phrase. */
export function statusCountsText(
  statuses: readonly WeeklyProductStatus[],
  t: AppTranslator<"headReports">,
  // Directions are neuter in Russian and a lead has a blocker: each words the count itself.
  blockedKey:
    "page.countBlocked" | "page.directionsBlocked" | "page.leadsBlocked" = "page.countBlocked",
): string {
  return countStatuses(statuses)
    .map(({ status, count }) =>
      t(status === "blocked" ? blockedKey : COUNT_KEYS[status], { count }),
    )
    .join(", ");
}
