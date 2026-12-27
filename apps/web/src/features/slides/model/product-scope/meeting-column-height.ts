import { createTranslatorFor } from "../../../../i18n/translate";
import type { MeetingDirection, MeetingProduct, MeetingRecord } from "./meeting-slide-products";
import { SCENE, textLines } from "./slide-text-height";

export type MeetingListKind = MeetingRecord["kind"];

/** One entry of a list: a record, or a direction line under the risks. */
export type MeetingEntry = MeetingRecord | MeetingDirection;

export interface MeetingBlock {
  readonly kind: MeetingListKind;
  // The list began on an earlier slide.
  readonly continued: boolean;
  // A further column of the list that starts to the left, without a heading.
  readonly flowed: boolean;
  // Space between the entries, in scene units.
  readonly gap: number;
  readonly records: readonly MeetingRecord[];
  readonly directions: readonly MeetingDirection[];
}

export interface MeetingColumn {
  readonly width: number;
  // Full enough to share the free height out to its rows.
  readonly stretched: boolean;
  readonly blocks: readonly MeetingBlock[];
}

// What each row spends beside its text: stripe and paddings, icon, dot.
const RISK_INSET = 29;
const LINE_INSET = 31;
const CURRENT_INSET = 30;
const DOT_INSET = 15;
// A risk card: its paddings, then the row with its kind and author and the gap under it.
const CARD_PADDING = 16;
const CARD_HEADER_GAP = 2;
const CARD_EXTRA = CARD_PADDING + SCENE.lineHeight + CARD_HEADER_GAP;
const CURRENT_MIN_HEIGHT = 72;
const ROW_PADDING = 10;
const LINE_PADDING = 6;

const LIST_GAP: Record<MeetingListKind, number> = {
  risks: 8,
  // The hairline between two rows.
  current: 1,
  next: 8,
  decisions: 8,
};
const SPREAD_GAP = 26;

const textHeight = (text: string, width: number): number =>
  textLines(text, width) * SCENE.lineHeight;

// Russian has the longer word: the estimate may only be too tall.
const LONGEST_PRIORITY = createTranslatorFor("ru", "siteSlides")("header.priorityBadge");

// The browser never breaks inside the author's name, so it is measured as one word.
function recordText({ rank, text, author }: MeetingRecord): string {
  const badge = rank === null ? "" : `${LONGEST_PRIORITY}\u00A0\u00A0 `;
  const name = `· ${author}`.replaceAll(" ", "\u00A0");
  return `${badge}${text} ${name}`;
}

function riskHeight({ text, impactLine }: MeetingRecord, width: number): number {
  const room = width - RISK_INSET;
  const impact = impactLine === null ? 0 : textHeight(impactLine, room);
  return CARD_EXTRA + textHeight(text, room) + impact;
}

function measureEntry(entry: MeetingEntry, width: number): number {
  if (!("kind" in entry)) {
    const line = [entry.name, entry.tail].filter((part) => part !== "").join(" ");
    return LINE_PADDING + textHeight(line, width - LINE_INSET);
  }
  switch (entry.kind) {
    case "risks":
      return riskHeight(entry, width);
    case "current": {
      const height = textHeight(recordText(entry), width - CURRENT_INSET) + ROW_PADDING;
      return Math.max(CURRENT_MIN_HEIGHT, height);
    }
    case "next":
    case "decisions":
      return textHeight(recordText(entry), width - DOT_INSET);
  }
}

// The layout tries many splits of the same entries: each is measured once per width.
const measured = new WeakMap<MeetingEntry, Map<number, number>>();

export function entryHeight(entry: MeetingEntry, width: number): number {
  const widths = measured.get(entry) ?? new Map<number, number>();
  measured.set(entry, widths);
  const height = widths.get(width) ?? measureEntry(entry, width);
  widths.set(width, height);
  return height;
}

export interface ListShape {
  readonly kind: MeetingListKind;
  readonly width: number;
  readonly gap: number;
}

export function listHeight(entries: readonly MeetingEntry[], { width, gap }: ListShape): number {
  const rows = entries.reduce((sum, entry) => sum + entryHeight(entry, width), 0);
  return rows + gap * Math.max(0, entries.length - 1);
}

/** How many entries from the start of the list fit the height. */
export function fitCount(
  entries: readonly MeetingEntry[],
  { width, gap }: ListShape,
  height: number,
): number {
  // Where each entry ends when the list is drawn from the top.
  const ends = entries.reduce<readonly number[]>(
    (above, entry) => [...above, (above.at(-1) ?? -gap) + gap + entryHeight(entry, width)],
    [],
  );
  const over = ends.findIndex((end) => end > height);
  return over === -1 ? entries.length : over;
}

export const listShape = (kind: MeetingListKind, width: number): ListShape => ({
  kind,
  width,
  gap: LIST_GAP[kind],
});

// Plans and decisions that stand alone spread out when the whole list still fits.
export function spreadShape(
  entries: readonly MeetingEntry[],
  shape: ListShape,
  height: number,
): ListShape {
  if (shape.kind !== "next" && shape.kind !== "decisions") return shape;
  const spread = { ...shape, gap: SPREAD_GAP };
  return listHeight(entries, spread) <= height ? spread : shape;
}

/** The height of a column with its headings, at the width it is drawn. */
export function meetingColumnHeight({
  width,
  blocks,
}: Pick<MeetingColumn, "width" | "blocks">): number {
  const lists = blocks.reduce((sum, { kind, gap, records, directions }) => {
    const entries = [...records, ...directions];
    return sum + SCENE.headingHeight + listHeight(entries, { kind, width, gap });
  }, 0);
  return lists + SCENE.listGap * Math.max(0, blocks.length - 1);
}

/** The height a slide of the product leaves to its columns. */
export function meetingSlideRoom({ title, owner }: MeetingProduct): number {
  const heading = owner === null ? title : `${title} ${owner}`;
  const lines = textLines(heading, SCENE.titleWidth, SCENE.titleFontSize);
  return SCENE.room - SCENE.titleLineHeight * (lines - 1);
}
