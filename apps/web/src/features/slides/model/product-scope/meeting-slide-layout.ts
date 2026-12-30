import type { MeetingColumn, MeetingEntry, MeetingListKind } from "./meeting-column-height";
import { meetingColumnHeight, meetingSlideRoom } from "./meeting-column-height";
import {
  COLUMN_WIDTH,
  type DraftColumn,
  draftColumns,
  type MeetingQueue,
} from "./meeting-slide-columns";
import type { MeetingDirection, MeetingProduct, MeetingRecord } from "./meeting-slide-products";
import { SCENE } from "./slide-text-height";

export interface MeetingSlide {
  // "product:part": the identity a deck remembers its selection by.
  readonly key: string;
  readonly product: MeetingProduct;
  readonly part: number;
  readonly partTotal: number;
  readonly columns: readonly MeetingColumn[];
  /** On the closing summary: the products without records, in deck order. */
  readonly noRecords?: readonly MeetingProduct[] | undefined;
}

const USUAL_GAP = 28;
const RISK_GAP = 18;
const MAX_COLUMNS = 3;
// A shorter column stays at the top: stretched, a few records would fill the slide.
const STRETCH_FROM = 0.75;

const isRiskColumn = (blocks: DraftColumn): boolean => blocks[0]?.kind === "risks";

// Three columns beside risks take the widths of the picture.
function threeWidths(
  columns: readonly DraftColumn[],
  riskColumns: number,
): readonly number[] | null {
  const { risks, third, current, plans, noCurrent } = COLUMN_WIDTH;
  if (columns.length < MAX_COLUMNS || riskColumns === 0) return null;
  if (riskColumns > 1) return [risks, risks, third];
  return columns[1]?.[0]?.kind === "current"
    ? [risks, current, plans]
    : [risks, noCurrent, noCurrent];
}

// The columns that are there share the width of the slide.
function columnWidths(columns: readonly DraftColumn[]): readonly number[] {
  const riskColumns = columns.filter(isRiskColumn).length;
  const fixed = threeWidths(columns, riskColumns);
  if (fixed !== null) return fixed;
  const gap = riskColumns > 1 ? RISK_GAP : USUAL_GAP;
  const width = (SCENE.contentWidth - gap * (columns.length - 1)) / columns.length;
  return columns.map(() => width);
}

const isRecord = (entry: MeetingEntry): entry is MeetingRecord => "kind" in entry;
const isLine = (entry: MeetingEntry): entry is MeetingDirection => !("kind" in entry);

function toColumns(
  drafts: readonly DraftColumn[],
  { shown, room }: { readonly shown: ReadonlySet<MeetingListKind>; readonly room: number },
): readonly MeetingColumn[] {
  const widths = columnWidths(drafts);
  return drafts.map((draft, index) => {
    const width = widths[index] ?? SCENE.contentWidth;
    const blocks = draft.map(({ kind, gap, entries }) => ({
      kind,
      gap,
      continued: shown.has(kind),
      flowed: drafts.slice(0, index).some((left) => left.some((block) => block.kind === kind)),
      records: entries.filter(isRecord),
      directions: entries.filter(isLine),
    }));
    const stretched = meetingColumnHeight({ width, blocks }) >= room * STRETCH_FROM;
    return { width, stretched, blocks };
  });
}

function remaining(queue: MeetingQueue, drafts: readonly DraftColumn[]): MeetingQueue {
  const taken = (kind: MeetingListKind): number =>
    drafts
      .flat()
      .filter((block) => block.kind === kind)
      .reduce((sum, block) => sum + block.entries.length, 0);
  return {
    risks: queue.risks.slice(taken("risks")),
    current: queue.current.slice(taken("current")),
    next: queue.next.slice(taken("next")),
    decisions: queue.decisions.slice(taken("decisions")),
  };
}

interface Progress {
  readonly queue: MeetingQueue;
  readonly shown: ReadonlySet<MeetingListKind>;
}

function productPages(
  { queue, shown }: Progress,
  room: number,
): readonly (readonly MeetingColumn[])[] {
  const drafts = draftColumns(queue, room);
  if (drafts.length === 0) return [];
  const rest = remaining(queue, drafts);
  const next = new Set([...shown, ...drafts.flat().map((block) => block.kind)]);
  return [toColumns(drafts, { shown, room }), ...productPages({ queue: rest, shown: next }, room)];
}

function productSlides(product: MeetingProduct): readonly MeetingSlide[] {
  const queue: MeetingQueue = {
    risks: [...product.risks, ...product.lines.filter((line) => line.status !== null)],
    current: [...product.current, ...product.lines.filter((line) => line.status === null)],
    next: product.next,
    decisions: product.decisions,
  };
  const pages = productPages({ queue, shown: new Set() }, meetingSlideRoom(product));
  // A fallback slide without product cards keeps its own empty slide.
  const columnsByPart = pages.length === 0 ? [[]] : pages;
  return columnsByPart.map((columns, index) => ({
    key: `${product.key}:${String(index + 1)}`,
    product,
    part: index + 1,
    partTotal: columnsByPart.length,
    columns,
  }));
}

const NO_RECORDS_SLIDE_KEY = "empty-products";

function hasRecords(product: MeetingProduct): boolean {
  return (
    product.risks.length +
      product.lines.length +
      product.current.length +
      product.next.length +
      product.decisions.length >
    0
  );
}

function isProductWithoutRecords(product: MeetingProduct): boolean {
  return product.fallback !== true && !hasRecords(product);
}

function noRecordsSlide(products: readonly MeetingProduct[]): MeetingSlide {
  return {
    key: NO_RECORDS_SLIDE_KEY,
    product: {
      key: NO_RECORDS_SLIDE_KEY,
      title: "",
      owner: null,
      status: null,
      counters: { current: 0, risks: 0, blockers: 0 },
      risks: [],
      current: [],
      next: [],
      decisions: [],
      directions: [],
      lines: [],
    },
    part: 1,
    partTotal: 1,
    columns: [],
    noRecords: products,
  };
}

/** The heading a strip card, the announcement and the slide use. */
export function slideHeading(slide: MeetingSlide, noRecordsTitle: string): string {
  return slide.noRecords === undefined ? slide.product.title : noRecordsTitle;
}

/** Splits products into slides from their text alone, the same on every screen. */
export function layoutMeetingSlides(products: readonly MeetingProduct[]): readonly MeetingSlide[] {
  const slides: MeetingSlide[] = [];
  const noRecords: MeetingProduct[] = [];
  for (const product of products) {
    if (isProductWithoutRecords(product)) noRecords.push(product);
    else slides.push(...productSlides(product));
  }
  if (noRecords.length > 0) slides.push(noRecordsSlide(noRecords));
  return slides;
}
