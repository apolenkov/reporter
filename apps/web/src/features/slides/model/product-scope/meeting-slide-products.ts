import type { TrafficLightStatus, UnbackedMark } from "@weeklyreport/shared";
import { aggregateTrafficLight, shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { unbackedMarkText } from "../../../../shared/lib/format/unbacked-mark";
import type { SectionSlideModel } from "../section-slide-contracts";
import type { GridProductCard, GridSubsection } from "../slide-grid-authors/slide-grid-products";
import type {
  GridColumnKey,
  GridRow,
  GridRowEditableRef,
  GridTone,
} from "../slide-grid-authors/slide-grid-rows";

export interface MeetingRecord {
  readonly id: string;
  readonly kind: GridColumnKey;
  readonly text: string;
  readonly author: string;
  readonly tone: GridTone;
  // The state in words, for readers who do not see its mark, and for paper.
  readonly stateWord: string;
  readonly rank: number | null;
  readonly impact: string | null;
  // The impact with its label, as a risk card shows and measures it.
  readonly impactLine: string | null;
  readonly mitigation: string | null;
  readonly stages: readonly string[];
  readonly directionName: string | null;
  readonly editableRef: GridRowEditableRef | null;
}

/** A direction, or the note of a status mark that no risk explains (no name). */
export interface MeetingDirection {
  readonly id: string;
  readonly name: string;
  readonly status: TrafficLightStatus | null;
  readonly note: string | null;
  // What the slide line says after the name.
  readonly tail: string;
}

export interface MeetingProduct {
  readonly key: string;
  readonly title: string;
  readonly owner: string | null;
  readonly status: TrafficLightStatus | null;
  readonly statusScope?: "directions" | "risks" | undefined;
  /** A slide without product cards (activity fallback) keeps its own empty slide. */
  readonly fallback?: boolean | undefined;
  readonly counters: {
    readonly current: number;
    readonly risks: number;
    readonly blockers: number;
  };
  readonly risks: readonly MeetingRecord[];
  readonly current: readonly MeetingRecord[];
  readonly next: readonly MeetingRecord[];
  readonly decisions: readonly MeetingRecord[];
  readonly directions: readonly MeetingDirection[];
  /** Weekly descriptions travel with current work, without adding to its count. */
  readonly weeklyNotes?: readonly MeetingDirection[];
  // Lines under the risks: blocked and at-risk directions, then the mark note.
  readonly lines: readonly MeetingDirection[];
}

/** "product" aggregates every lead per product; "lead" names the lead on each. */
export type MeetingScope = "lead" | "product";

interface RecordContext {
  readonly authors: ReadonlyMap<string, string>;
  readonly locale: AppLocale;
}

function toRecord(
  row: GridRow,
  subsection: GridSubsection,
  { kind, authors, locale }: RecordContext & { readonly kind: GridColumnKey },
): MeetingRecord {
  const t = createTranslatorFor(locale, "siteSlides");
  const impact = row.impact ?? null;
  const prefix = `${t("rows.detailImpact")}:`;
  return {
    id: row.id,
    kind,
    text: row.text,
    author: authors.get(row.authorId) ?? t("header.unknownAuthor"),
    tone: row.tone,
    stateWord: row.hoverLabel,
    rank: row.rank ?? null,
    impact,
    impactLine: impact === null || impact.startsWith(prefix) ? impact : `${prefix} ${impact}`,
    mitigation: row.mitigation ?? null,
    stages: row.stageNames,
    directionName: subsection.kind === "project" ? subsection.name : null,
    editableRef: row.editableRef ?? null,
  };
}

// Stable: records of equal weight keep the order the grid gave them.
const byWeight = (
  records: readonly MeetingRecord[],
  weight: (record: MeetingRecord) => number,
): readonly MeetingRecord[] => [...records].sort((a, b) => weight(a) - weight(b));

const rankWeight = (record: MeetingRecord): number => record.rank ?? Number.MAX_SAFE_INTEGER;
const severityWeight = (record: MeetingRecord): number => (record.tone === "blocked" ? 0 : 1);

function productRecords(card: GridProductCard, context: RecordContext) {
  const of = (kind: GridColumnKey): readonly MeetingRecord[] =>
    card.subsections.flatMap((subsection) =>
      subsection.columns[kind].map((row) => toRecord(row, subsection, { ...context, kind })),
    );
  return {
    risks: byWeight(of("risks"), severityWeight),
    current: byWeight(of("current"), rankWeight),
    next: byWeight(of("next"), rankWeight),
    decisions: of("decisions"),
  };
}

function statusWord(status: TrafficLightStatus, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "common");
  return (status === "red" ? t("statuses.blocked") : t("statuses.atRisk")).toLocaleLowerCase(
    locale,
  );
}

function toDirection(subsection: GridSubsection, locale: AppLocale): MeetingDirection {
  const { id, name, status, note } = subsection;
  const word = status === null || status === "green" ? "" : statusWord(status, locale);
  const tail = [word, note ?? ""].filter((part) => part !== "").join(": ");
  return { id, name, status, note, tail };
}

interface LineContext {
  readonly key: string;
  readonly locale: AppLocale;
}

function markLine(key: string, mark: UnbackedMark, locale: AppLocale): MeetingDirection {
  const tail = unbackedMarkText(mark, locale);
  return { id: `${key}:mark`, name: "", status: mark, note: null, tail };
}

// The note would contradict a blocker, or a risk, that stands right above it.
function markLines(
  card: GridProductCard,
  risks: readonly MeetingRecord[],
  { key, locale }: LineContext,
): readonly MeetingDirection[] {
  const mark = card.unbackedMark;
  if (mark === null) return [];
  const isExplained = risks.some(({ tone }) => mark === "yellow" || tone === "blocked");
  return isExplained ? [] : [markLine(key, mark, locale)];
}

function productLines(
  card: GridProductCard,
  risks: readonly MeetingRecord[],
  context: LineContext,
): Pick<MeetingProduct, "directions" | "lines"> {
  const { locale } = context;
  const directions = card.subsections
    .filter((subsection) => subsection.kind === "project")
    .map((subsection) => toDirection(subsection, locale));
  const alarms = directions.filter(({ status }) => status === "red" || status === "yellow");
  return { directions, lines: [...alarms, ...markLines(card, risks, context)] };
}

interface ProductContext extends RecordContext {
  readonly slide: SectionSlideModel;
  readonly owner: string | null;
}

// A linked activity can raise the slide above the report. An unsupported
// manual mark stays in the notes and cannot raise a risk to a blocker.
function slideStatus(
  card: GridProductCard,
  directions: readonly MeetingDirection[],
  risks: readonly MeetingRecord[],
): Pick<MeetingProduct, "status" | "statusScope"> {
  const base = aggregateTrafficLight([
    card.status,
    ...risks.map((risk) => (risk.tone === "blocked" ? "red" : "yellow")),
  ]);
  const status = aggregateTrafficLight([base, ...directions.map((direction) => direction.status)]);
  if (status !== base) return { status, statusScope: "directions" };
  if (card.unbackedMark === "red" && status === "yellow" && risks.length > 0)
    return { status, statusScope: "risks" };
  return { status };
}

function toProduct(card: GridProductCard, context: ProductContext): MeetingProduct {
  const key = `${context.slide.id}:${card.id}`;
  const records = productRecords(card, context);
  const lines = productLines(card, records.risks, { key, locale: context.locale });
  const blockers = records.risks.filter((risk) => risk.tone === "blocked").length;
  return {
    key,
    title: card.name,
    owner: context.owner,
    fallback: false,
    ...slideStatus(card, lines.directions, records.risks),
    counters: { current: records.current.length, risks: records.risks.length, blockers },
    weeklyNotes: card.subsections.flatMap(({ id, kind, note }) =>
      kind === "product-level" && note !== null
        ? [{ id, name: "", status: null, note, tail: note }]
        : [],
    ),
    ...records,
    ...lines,
  };
}

const TONE_STATUS = { blocked: "red", warning: "yellow", ready: "green", empty: null } as const;

// An activity fallback slide, or a section without products, has no records.
function bareProduct(slide: SectionSlideModel, owner: string | null): MeetingProduct {
  return {
    key: slide.id,
    title: slide.ownerName,
    owner,
    fallback: true,
    status: TONE_STATUS[slide.tone],
    counters: { current: slide.currentCount, risks: slide.riskCount, blockers: 0 },
    risks: [],
    current: [],
    next: [],
    decisions: [],
    directions: [],
    lines: [],
  };
}

/** The products of one slide model, with flat records in the order of a slide. */
export function meetingProducts(
  slide: SectionSlideModel,
  scope: MeetingScope,
  locale: AppLocale = "en",
): readonly MeetingProduct[] {
  const owner = scope === "lead" ? slide.ownerName : null;
  const cards = slide.grid?.products ?? [];
  if (cards.length === 0) {
    // The title of a bare slide is already the owner's name.
    return [bareProduct(slide, null)];
  }
  const authors = new Map(
    slide.grid?.authors.map((author) => [author.id, shortNameFromName(author.name)]),
  );
  return cards.map((card) => toProduct(card, { slide, owner, authors, locale }));
}
