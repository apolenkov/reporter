"use client";

import type { CSSProperties, JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  MeetingBlock,
  MeetingColumn,
  MeetingListKind,
} from "../../model/product-scope/meeting-column-height";
import type { MeetingRecord } from "../../model/product-scope/meeting-slide-products";
import { SCENE } from "../../model/product-scope/slide-text-height";
import { MeetingCurrentRow, MeetingPlainRow } from "./meeting-record-row";
import { MeetingDirectionLine, MeetingRiskCard } from "./meeting-risk-card";

const units = (value: number): string => `${String(value / SCENE.textSize)}em`;

// Stacked columns and lists share a gap. A narrow page has no fixed height.
const rowGap = `max(1rem, ${units(SCENE.listGap)})`;

const HEADING_TONE: Readonly<Record<MeetingListKind, string>> = {
  risks: "text-[var(--color-destructive)]",
  current: "text-[var(--color-primary)]",
  next: "text-[var(--color-foreground)]",
  decisions: "text-[var(--color-status-in-progress-fg)]",
};

function Row({ record }: { readonly record: MeetingRecord }) {
  if (record.kind === "risks") return <MeetingRiskCard record={record} />;
  if (record.kind === "current") return <MeetingCurrentRow record={record} />;
  return <MeetingPlainRow record={record} />;
}

// A further column of one list keeps the place of its heading, so rows align.
function BlockHeading({ block }: { readonly block: MeetingBlock }) {
  const t = useTranslations("siteSlides");
  if (block.flowed) return <div aria-hidden="true" className="hidden h-[1.889em] @5xl:block" />;
  const heading = t(`meeting.headings.${block.kind}`);
  return (
    <h3
      className={`mb-[0.4em] text-scene-heading leading-[1.3] font-[650] ${HEADING_TONE[block.kind]}`}
    >
      {block.continued ? t("meeting.continued", { heading }) : heading}
    </h3>
  );
}

interface BlockProps {
  readonly block: MeetingBlock;
  readonly stretched: boolean;
  // Two lists in one column share its free height between their rows.
  readonly paired: boolean;
}

// The rows only grow into free space: the gap of the estimate is the minimum.
function Block({ block, stretched, paired }: BlockProps) {
  const { kind, gap, records, directions } = block;
  const spread = stretched && paired ? "justify-around" : "justify-start";
  return (
    <section
      data-testid={`slide-block-${kind}`}
      className="flex flex-col"
      style={stretched ? { flexGrow: records.length + directions.length } : undefined}
    >
      <BlockHeading block={block} />
      <ul
        className={`flex flex-col ${stretched ? "flex-1" : ""} ${spread}`}
        style={{ rowGap: kind === "current" ? 0 : units(gap) }}
      >
        {records.map((record) => (
          <Row key={`${record.author}:${record.id}`} record={record} />
        ))}
        {directions.map((line) => (
          <MeetingDirectionLine key={line.id} line={line} />
        ))}
      </ul>
    </section>
  );
}

// The space between columns is what their widths leave of the slide.
function columnGap(columns: readonly MeetingColumn[]): number {
  if (columns.length < 2) return 0;
  const taken = columns.reduce((sum, column) => sum + column.width, 0);
  return (SCENE.contentWidth - taken) / (columns.length - 1);
}

// One lead's record ids are unique, two leads' may repeat.
function columnKey({ blocks }: MeetingColumn): string {
  return blocks
    .map(({ records: [record], directions: [line] }) =>
      record === undefined ? line?.id : `${record.author}:${record.id}`,
    )
    .join();
}

function Column({ column: { width, stretched, blocks } }: { readonly column: MeetingColumn }) {
  return (
    <div
      data-testid="slide-column"
      className="flex min-w-0 flex-col @5xl:w-[var(--column-width)] @5xl:shrink-0"
      style={
        {
          "--column-width": units(width),
          rowGap,
        } as CSSProperties
      }
    >
      {blocks.map((block) => (
        <Block key={block.kind} block={block} stretched={stretched} paired={blocks.length > 1} />
      ))}
    </div>
  );
}

/** Draws the columns as the layout gave them. */
export function MeetingSlideColumns({
  columns,
  pending,
}: {
  readonly columns: readonly MeetingColumn[];
  // The counts name records the lead has not submitted yet.
  readonly pending: boolean;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  if (columns.length === 0) {
    return (
      <p className="pt-[0.667em] text-[var(--color-muted-foreground)]">
        {t(pending ? "meeting.pending" : "meeting.empty")}
      </p>
    );
  }
  return (
    <div
      className="flex flex-1 flex-col pt-[0.444em] @5xl:flex-row"
      style={{ rowGap, columnGap: units(columnGap(columns)) }}
    >
      {columns.map((column) => (
        <Column key={columnKey(column)} column={column} />
      ))}
    </div>
  );
}
