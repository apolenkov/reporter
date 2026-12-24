import { type JSX, type KeyboardEvent, type RefObject, useId, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type {
  GridAuthor,
  GridColumnKey,
  GridRow,
  GridRowEditableRef,
} from "../../model/slide-grid-authors/slide-grid-model";
import { TONE_BORDER, toneSrLabel } from "../slide-row-marks/slide-row-marks";
import { RowBody, RowDetails, RowMetadata } from "../slide-row-marks/slide-row-parts";

export { authorSlotBackground, StageLegend } from "../slide-row-marks/slide-row-marks";

export type SlideRowActivateHandler = (ref: GridRowEditableRef) => void;

// Activation is inert without editable lineage or a caller handler.
function createRowActivation({
  editableRef,
  onRowActivate,
}: {
  readonly editableRef: GridRowEditableRef | undefined;
  readonly onRowActivate: SlideRowActivateHandler | undefined;
}) {
  const activatable = editableRef !== undefined && onRowActivate !== undefined;
  const activate = () => {
    if (editableRef === undefined) return;
    onRowActivate?.(editableRef);
  };
  return { activatable, activate };
}

interface ItemRowProps {
  readonly row: GridRow;
  readonly author: GridAuthor | undefined;
  readonly showStages: boolean;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}

interface RowDisclosure {
  readonly expanded: boolean;
  readonly detailsId: string;
  readonly bodyRef: RefObject<HTMLButtonElement | null>;
  readonly toggle: () => void;
  readonly closeOnEscape: (event: KeyboardEvent) => void;
}

function useRowDisclosure(): RowDisclosure {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const bodyRef = useRef<HTMLButtonElement>(null);
  return {
    expanded,
    detailsId,
    bodyRef,
    toggle: () => {
      setExpanded((current) => !current);
    },
    closeOnEscape: (event: KeyboardEvent) => {
      if (!expanded || event.key !== "Escape") return;
      event.preventDefault();
      setExpanded(false);
      bodyRef.current?.focus();
    },
  };
}

function useRowLabels(row: GridRow, expanded: boolean) {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const words = { hoverLabel: row.hoverLabel, text: row.text };
  return {
    ariaLabel: expanded ? t("rows.collapseDetailsAria", words) : t("rows.expandDetailsAria", words),
    srLabel: toneSrLabel(row.tone, locale),
  };
}

interface RowContentProps extends Pick<ItemRowProps, "row" | "onRowActivate"> {
  readonly disclosure: RowDisclosure;
}

function RowContent({ row, onRowActivate, disclosure }: RowContentProps) {
  const { expanded, detailsId } = disclosure;
  const { ariaLabel, srLabel } = useRowLabels(row, expanded);
  const clampText = row.tone !== "at-risk" && row.tone !== "blocked" && row.tone !== "note";
  const { activatable, activate } = createRowActivation({
    editableRef: row.editableRef,
    onRowActivate,
  });
  return (
    <div data-testid="slide-row-content" className="min-w-0">
      {/* min-h = 2 lines at 13px x 1.3 line-height. */}
      <RowBody
        ariaLabel={ariaLabel}
        controls={detailsId}
        expanded={expanded}
        clamp={clampText}
        onEdit={activatable ? activate : undefined}
        onToggle={disclosure.toggle}
        buttonRef={disclosure.bodyRef}
      >
        {row.text}
        <span className="sr-only">{srLabel}</span>
      </RowBody>
      <RowDetails id={detailsId} {...{ row, expanded, activatable }} onEdit={activate} />
    </div>
  );
}

function ItemRow({ row, author, showStages, onRowActivate }: ItemRowProps) {
  const disclosure = useRowDisclosure();
  // Keep the card at two lines; the disclosure exposes its full text and
  // details. The metadata rail cannot change the prose's stable left edge.
  return (
    <li
      onKeyDown={disclosure.closeOnEscape}
      className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-stretch gap-x-1.5 rounded-md border px-2 py-1 text-compact leading-[1.3] ${TONE_BORDER[row.tone]}`}
    >
      <RowContent row={row} onRowActivate={onRowActivate} disclosure={disclosure} />
      <RowMetadata
        author={author}
        tone={row.tone}
        showStages={showStages}
        stageNames={row.stageNames}
      />
    </li>
  );
}

interface EmptyCellProps {
  readonly label: string;
  readonly columnKey: GridColumnKey | undefined;
}

function EmptyCell({ label, columnKey }: EmptyCellProps) {
  const t = useTranslations("siteSlides");
  const emptyAria =
    columnKey === undefined
      ? t("columns.emptyAriaFallback", { label })
      : t(`columns.emptyAria.${columnKey}`);
  const emptyMobile =
    columnKey === undefined
      ? t("columns.emptyMobileFallback", { label: label.toLowerCase() })
      : t(`columns.emptyMobile.${columnKey}`);
  return (
    <span
      role="img"
      aria-label={emptyAria}
      className="text-compact text-[var(--color-muted-foreground)]"
    >
      <span aria-hidden="true" className="max-sm:hidden">
        —
      </span>
      <span aria-hidden="true" className="sm:hidden">
        {emptyMobile}
      </span>
    </span>
  );
}

interface SlideCellProps {
  readonly rows: readonly GridRow[];
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly showStages: boolean;
  readonly label: string;
  readonly columnKey?: GridColumnKey | undefined;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}

// One grid cell: sorted rows of a single column, or the muted em-dash
// placeholder when the cell is empty (a short "No <label>" line on a phone).
export function SlideCell({
  rows,
  authorsById,
  showStages,
  label,
  columnKey,
  onRowActivate,
}: SlideCellProps): JSX.Element {
  if (rows.length === 0) return <EmptyCell label={label} columnKey={columnKey} />;
  return (
    <ul aria-label={label} className="min-w-0 space-y-1.5">
      {rows.map((row) => (
        <ItemRow
          key={row.id}
          row={row}
          author={authorsById.get(row.authorId)}
          showStages={showStages}
          onRowActivate={onRowActivate}
        />
      ))}
    </ul>
  );
}
