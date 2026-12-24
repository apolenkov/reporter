import {
  entryHeight,
  fitCount,
  listHeight,
  type ListShape,
  listShape,
  type MeetingEntry,
  type MeetingListKind,
  spreadShape,
} from "./meeting-column-height";
import { SCENE } from "./slide-text-height";

/** What is still to be shown of a product, list by list. */
export type MeetingQueue = Readonly<Record<MeetingListKind, readonly MeetingEntry[]>>;

export interface DraftBlock {
  readonly kind: MeetingListKind;
  readonly gap: number;
  readonly entries: readonly MeetingEntry[];
}

export type DraftColumn = readonly DraftBlock[];

const LIST_ORDER: readonly MeetingListKind[] = ["risks", "current", "next", "decisions"];

// Column widths the lists are measured at; a slide with fewer columns widens them.
export const COLUMN_WIDTH = {
  risks: 450,
  current: 458,
  plans: 420,
  noCurrent: 439,
  third: 448,
  equal: 442,
  half: 678,
  full: SCENE.contentWidth,
} as const;

interface SpreadWidths {
  readonly one: number;
  readonly two: number;
  readonly three: number;
}

const RISK_WIDTHS: SpreadWidths = {
  one: COLUMN_WIDTH.risks,
  two: COLUMN_WIDTH.risks,
  three: COLUMN_WIDTH.third,
};
const LONE_WIDTHS: SpreadWidths = {
  one: COLUMN_WIDTH.full,
  two: COLUMN_WIDTH.half,
  three: COLUMN_WIDTH.equal,
};

const column = (entries: readonly MeetingEntry[], { kind, gap }: ListShape): DraftColumn => [
  { kind, gap, entries },
];

// Two columns of one list, as even as the order allows.
function balanced(
  entries: readonly MeetingEntry[],
  shape: ListShape,
  height: number,
): readonly DraftColumn[] | null {
  const splits = entries.slice(1).map((_, index) => {
    const left = entries.slice(0, index + 1);
    const right = entries.slice(index + 1);
    const tallest = Math.max(listHeight(left, shape), listHeight(right, shape));
    return { left, right, tallest };
  });
  // On a tie the later split wins, so the left column is the longer one.
  const [best] = splits.toReversed().toSorted((a, b) => a.tallest - b.tallest);
  if (best === undefined || best.tallest > height) return null;
  return [column(best.left, shape), column(best.right, shape)];
}

function inOrder(
  entries: readonly MeetingEntry[],
  shape: ListShape,
  height: number,
): readonly DraftColumn[] {
  return [0, 1, 2].reduce<{ rest: readonly MeetingEntry[]; columns: readonly DraftColumn[] }>(
    ({ rest, columns }) => {
      const count = fitCount(rest, shape, height);
      return count === 0
        ? { rest, columns }
        : {
            rest: rest.slice(count),
            columns: [...columns, column(rest.slice(0, count), shape)],
          };
    },
    { rest: entries, columns: [] },
  ).columns;
}

// One list over one, two or three columns, whichever is the first to hold it.
function spread(
  kind: MeetingListKind,
  queue: MeetingQueue,
  { widths, height }: { readonly widths: SpreadWidths; readonly height: number },
): readonly DraftColumn[] {
  const entries = queue[kind];
  const one = listShape(kind, widths.one);
  if (listHeight(entries, one) <= height) {
    return [column(entries, spreadShape(entries, one, height))];
  }
  return (
    balanced(entries, listShape(kind, widths.two), height) ??
    inOrder(entries, listShape(kind, widths.three), height)
  );
}

// Lists one under another: each starts only after the one above it has ended.
function stack(
  queue: MeetingQueue,
  kinds: readonly MeetingListKind[],
  { width, room }: { readonly width: number; readonly room: number },
): DraftColumn {
  const pending = kinds.filter((kind) => queue[kind].length > 0);
  return pending.reduce<{ blocks: DraftColumn; used: number; open: boolean }>(
    (state, kind) => {
      if (!state.open) return state;
      const entries = queue[kind];
      const above = state.blocks.length === 0 ? 0 : SCENE.listGap;
      const height = room - state.used - above - SCENE.headingHeight;
      const plain = listShape(kind, width);
      const shape = pending.length === 1 ? spreadShape(entries, plain, height) : plain;
      const count = fitCount(entries, shape, height);
      if (count === 0) return { ...state, open: false };
      const taken = entries.slice(0, count);
      return {
        blocks: [...state.blocks, { kind, gap: shape.gap, entries: taken }],
        used: state.used + above + SCENE.headingHeight + listHeight(taken, shape),
        open: count === entries.length,
      };
    },
    { blocks: [], used: 0, open: true },
  ).blocks;
}

function besideOneRiskColumn(queue: MeetingQueue, room: number): readonly DraftColumn[] {
  if (queue.current.length > 0) {
    return [
      stack(queue, ["current"], { width: COLUMN_WIDTH.current, room }),
      stack(queue, ["next", "decisions"], { width: COLUMN_WIDTH.plans, room }),
    ];
  }
  return [
    stack(queue, ["next"], { width: COLUMN_WIDTH.noCurrent, room }),
    stack(queue, ["decisions"], { width: COLUMN_WIDTH.noCurrent, room }),
  ];
}

function withRisks(queue: MeetingQueue, room: number): readonly DraftColumn[] {
  const height = room - SCENE.headingHeight;
  const risks = spread("risks", queue, { widths: RISK_WIDTHS, height });
  if (risks.length === 1) return [...risks, ...besideOneRiskColumn(queue, room)];
  if (risks.length === 2) {
    return [
      ...risks,
      stack(queue, ["current", "next", "decisions"], { width: COLUMN_WIDTH.third, room }),
    ];
  }
  return risks;
}

function withoutRisks(queue: MeetingQueue, room: number): readonly DraftColumn[] {
  const kinds = LIST_ORDER.filter((kind) => queue[kind].length > 0);
  const [first, ...others] = kinds;
  if (first === undefined) return [];
  if (others.length === 0) {
    return spread(first, queue, { widths: LONE_WIDTHS, height: room - SCENE.headingHeight });
  }
  const width = others.length === 1 ? COLUMN_WIDTH.half : COLUMN_WIDTH.equal;
  return kinds.map((kind) => stack(queue, [kind], { width, room }));
}

// A record taller than a narrow column gets its list alone across the slide.
function oversized(queue: MeetingQueue, room: number): DraftColumn | null {
  const kind = LIST_ORDER.find((list) => queue[list].length > 0);
  const head = kind === undefined ? undefined : queue[kind][0];
  const height = room - SCENE.headingHeight;
  if (kind === undefined || head === undefined) return null;
  const narrow = kind === "risks" ? COLUMN_WIDTH.third : COLUMN_WIDTH.plans;
  if (entryHeight(head, narrow) <= height) return null;
  const shape = listShape(kind, COLUMN_WIDTH.full);
  // Even a record taller than the whole slide is shown: the slide grows.
  const count = Math.max(1, fitCount(queue[kind], shape, height));
  return column(queue[kind].slice(0, count), shape);
}

/** The columns of the next slide: a prefix of each list of the queue. */
export function draftColumns(queue: MeetingQueue, room: number): readonly DraftColumn[] {
  const alone = oversized(queue, room);
  if (alone !== null) return [alone];
  const columns = queue.risks.length > 0 ? withRisks(queue, room) : withoutRisks(queue, room);
  return columns.filter((blocks) => blocks.length > 0);
}
