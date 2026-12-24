import type { TrafficLightStatus } from "@weeklyreport/shared";
import { type ReportSectionReadModel, STAGE_NAMES } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";

export type SlideTrafficStatus = TrafficLightStatus | null;

// Trimmed non-empty text is the shared content predicate for every row filter.
export function hasText(text: string | null | undefined): text is string {
  return typeof text === "string" && text.trim().length > 0;
}

// Frame tone maps the row status to its bordered two-line card treatment.
export type GridTone =
  "neutral" | "planned" | "note" | "completed" | "at-risk" | "blocked" | "paused" | "postponed";

// Stable display order for row status glyphs and the footer legend.
export const ROW_TONE_ORDER: readonly GridTone[] = [
  "neutral",
  "planned",
  "completed",
  "paused",
  "at-risk",
  "blocked",
  "postponed",
  "note",
];

type GridRowKind = "item" | "risk" | "decision";

export interface GridRowEditableRef {
  readonly kind: GridRowKind;
  readonly stableId: string;
}

interface GridRowDetail {
  readonly label: string;
  readonly text: string;
}

export interface GridAuthor {
  readonly id: string;
  readonly name: string;
  readonly role?: string;
  readonly initials: string;
  readonly colorIndex: number;
  readonly isOwner: boolean;
}

export interface GridRow {
  readonly id: string;
  readonly text: string;
  readonly authorId: string;
  readonly tone: GridTone;
  // Hover combines this status with full text while the row body stays clamped.
  readonly hoverLabel: string;
  // Supporting prose stays out of the compact card and appears in full-text disclosure.
  readonly details?: readonly GridRowDetail[];
  readonly stageNames: readonly string[];
  // The author's own priority; a co-owner's row never carries it.
  readonly rank?: number;
  readonly impact?: string;
  readonly mitigation?: string;
  readonly editableRef?: GridRowEditableRef;
}

/** The trimmed prose of a risk or decision, without the fields left blank. */
export function rowProse(
  impact: string | null | undefined,
  mitigation?: string | null,
): Pick<GridRow, "impact" | "mitigation"> {
  return {
    ...(hasText(impact) ? { impact: impact.trim() } : {}),
    ...(hasText(mitigation) ? { mitigation: mitigation.trim() } : {}),
  };
}

export interface GridColumns {
  readonly current: readonly GridRow[];
  readonly next: readonly GridRow[];
  readonly risks: readonly GridRow[];
  readonly decisions: readonly GridRow[];
}

export type GridColumnKey = keyof GridColumns;

// Load-bearing: record-identity strings and page chunking must walk the
// columns in the same order, so both read this single table.
export const COLUMN_ORDER: readonly (keyof GridColumns)[] = [
  "current",
  "next",
  "risks",
  "decisions",
];

const UNKNOWN_STAGE_RANK = STAGE_NAMES.length;

function stageRank(stageName: string): number {
  const index = STAGE_NAMES.findIndex((canonical) => canonical === stageName);
  return index === -1 ? UNKNOWN_STAGE_RANK : index;
}

// Canonical pipeline names sort first; unknown names stay last.
export function sortStageNames(names: readonly string[]): readonly string[] {
  return [...names].sort((a, b) => stageRank(a) - stageRank(b));
}

type OwnItem = ReportSectionReadModel["items"][number];
type OwnRisk = ReportSectionReadModel["risks"][number];
type OwnDecision = ReportSectionReadModel["decisions"][number];

const rowId = (
  record: { readonly id?: string | undefined; readonly stableId?: string | undefined },
  kind: string,
  index: number,
): string => record.id ?? record.stableId ?? `${kind}-${String(index)}`;

const editableRef = (
  kind: GridRowKind,
  stableId: string | null | undefined,
): { readonly editableRef: GridRowEditableRef } | Record<string, never> =>
  stableId == null ? {} : { editableRef: { kind, stableId } };

export interface ToneEntry {
  readonly tone: GridTone;
  readonly hoverLabel: string;
}

// Exhaustive status mapping intentionally has no default, so new workflow
// members fail the build instead of silently becoming neutral.
export function itemToneEntry(
  status: OwnItem["workflowStatus"],
  locale: AppLocale = "en",
): ToneEntry {
  const tCommon = createTranslatorFor(locale, "common");
  switch (status) {
    case "done":
      return { tone: "completed", hoverLabel: tCommon("progress.done") };
    case "paused":
      return { tone: "paused", hoverLabel: tCommon("progress.paused") };
    case "postponed":
      return { tone: "postponed", hoverLabel: tCommon("progress.postponed") };
    case "planned":
      return { tone: "planned", hoverLabel: tCommon("progress.planned") };
    case "in_progress":
      return { tone: "neutral", hoverLabel: tCommon("progress.inProgress") };
  }
}

interface RowContext {
  readonly owner: GridAuthor;
  readonly index: number;
  readonly locale: AppLocale;
}

export function buildOwnItemRow(item: OwnItem, { owner, index, locale }: RowContext): GridRow {
  const { tone, hoverLabel } = itemToneEntry(item.workflowStatus, locale);
  return {
    id: rowId(item, "item", index),
    text: item.text.trim(),
    authorId: owner.id,
    tone,
    hoverLabel,
    ...(item.priorityRank == null ? {} : { rank: item.priorityRank }),
    stageNames: sortStageNames(item.stageNames),
    ...editableRef("item", item.stableId),
  };
}

export function buildOwnRiskRow(risk: OwnRisk, { owner, index, locale }: RowContext): GridRow {
  const tCommon = createTranslatorFor(locale, "common");
  const tSlides = createTranslatorFor(locale, "siteSlides");
  const blocked = risk.severity === "blocked";
  const details: GridRowDetail[] = [
    ...(hasText(risk.impact)
      ? [{ label: tSlides("rows.detailImpact"), text: risk.impact.trim() }]
      : []),
    ...(hasText(risk.mitigation)
      ? [{ label: tSlides("rows.detailMitigation"), text: risk.mitigation.trim() }]
      : []),
  ];
  return {
    id: rowId(risk, "risk", index),
    text: risk.risk.trim(),
    authorId: owner.id,
    tone: blocked ? "blocked" : "at-risk",
    hoverLabel: blocked ? tCommon("statuses.blocked") : tCommon("statuses.atRisk"),
    ...(details.length === 0 ? {} : { details }),
    ...rowProse(risk.impact, risk.mitigation),
    stageNames: sortStageNames(risk.stageNames),
    ...editableRef("risk", risk.stableId),
  };
}

export function buildOwnDecisionRow(
  decision: OwnDecision,
  { owner, index, locale }: RowContext,
): GridRow {
  const tSlides = createTranslatorFor(locale, "siteSlides");
  const details: GridRowDetail[] = hasText(decision.impact)
    ? [{ label: tSlides("rows.detailImpact"), text: decision.impact.trim() }]
    : [];
  return {
    id: rowId(decision, "decision", index),
    text: decision.text.trim(),
    authorId: owner.id,
    // Decisions are facts, not work in flight — solid quiet frame.
    tone: "note",
    hoverLabel: tSlides("rows.toneDecision"),
    ...(details.length === 0 ? {} : { details }),
    ...rowProse(decision.impact),
    stageNames: sortStageNames(decision.stageNames),
    ...editableRef("decision", decision.stableId),
  };
}

const FIRST_STAGE_FALLBACK_RANK = UNKNOWN_STAGE_RANK + 1;

function firstStageRank(row: GridRow): number {
  const [firstStage] = row.stageNames;
  return firstStage === undefined ? FIRST_STAGE_FALLBACK_RANK : stageRank(firstStage);
}

// Sort by stage, then author order, then original position for stable cells.
export function sortCellRows(
  rows: readonly GridRow[],
  authorOrder: ReadonlyMap<string, number>,
): readonly GridRow[] {
  const position = new Map(rows.map((row, index) => [row.id, index]));
  const authorRank = (row: GridRow): number => authorOrder.get(row.authorId) ?? authorOrder.size;
  return [...rows].sort(
    (a, b) =>
      firstStageRank(a) - firstStageRank(b) ||
      authorRank(a) - authorRank(b) ||
      (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0),
  );
}
