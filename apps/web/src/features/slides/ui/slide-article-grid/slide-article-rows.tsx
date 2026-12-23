import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { type JSX, type ReactNode, type RefObject, useId, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { shortItemLabel } from "../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import type {
  GridAuthor,
  GridColumnKey,
  GridRow,
  GridRowEditableRef,
} from "../../model/slide-grid-authors/slide-grid-model";
import {
  AuthorBadge,
  RowStatusGlyph,
  StageWatermarks,
  TONE_BORDER,
  toneSrLabel,
} from "../slide-layout/slide-row-marks";

export { authorSlotBackground, StageLegend } from "../slide-layout/slide-row-marks";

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

// The prose is the disclosure for every row. Editable rows retain deliberate
// double-click editing and gain an explicit keyboard path after expansion.
function RowBody({
  ariaLabel,
  controls,
  expanded,
  clamp,
  onEdit,
  onToggle,
  buttonRef,
  children,
}: {
  readonly ariaLabel: string;
  readonly controls: string;
  readonly expanded: boolean;
  readonly clamp: boolean;
  readonly onEdit: (() => void) | undefined;
  readonly onToggle: () => void;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly children: ReactNode;
}) {
  // Current work and Next focus keep the compact two-line clamp on desktop
  // (four lines on phones); Risks and Decisions always show their full text.
  const clampClass = clamp ? "line-clamp-4 md:line-clamp-2 print:line-clamp-none" : "";
  const bodyClassName = `${expanded ? "" : clampClass} min-h-[34px] whitespace-normal break-words hyphens-auto`;
  return (
    <Button
      variant="bare"
      ref={buttonRef}
      type="button"
      // The button is the record itself, so paper keeps it and shows it in full.
      data-print-content="true"
      aria-controls={controls}
      aria-expanded={expanded}
      aria-label={ariaLabel}
      onClick={onToggle}
      onDoubleClick={onEdit}
      className={`${bodyClassName} w-full rounded-sm text-left`}
    >
      {children}
    </Button>
  );
}

function RowDetails({
  id,
  row,
  expanded,
  activatable,
  onEdit,
}: {
  readonly id: string;
  readonly row: GridRow;
  readonly expanded: boolean;
  readonly activatable: boolean;
  readonly onEdit: () => void;
}) {
  const t = useTranslations("siteSlides");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  return (
    <div
      id={id}
      hidden={!expanded}
      className="mt-1 space-y-1 border-t border-current/15 pt-1 text-compact"
    >
      {expanded && (
        <>
          <p className="font-medium">{row.hoverLabel}</p>
          {(row.details ?? []).map(({ label, text }) => (
            <p key={label}>
              <span className="font-medium">{label}:</span> {text}
            </p>
          ))}
          {row.stageNames.length > 0 && (
            <p data-testid="slide-row-details-stages">
              <span className="font-medium">{t("rows.detailStages")}:</span>{" "}
              {stageDisplayList(row.stageNames, locale)}
            </p>
          )}
          {activatable && (
            <Button
              variant="bare"
              type="button"
              aria-label={t("rows.editAria", {
                hoverLabel: row.hoverLabel,
                excerpt: shortItemLabel(row.text),
              })}
              onClick={onEdit}
              className="rounded-sm px-1 py-0.5 font-medium text-[var(--color-muted-foreground)] underline-offset-2 hover:text-[var(--color-foreground)] hover:underline"
            >
              {tCommon("actions.edit")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function RowMetadata({
  author,
  tone,
  showStages,
  stageNames,
}: {
  readonly author: GridAuthor | undefined;
  readonly tone: GridRow["tone"];
  readonly showStages: boolean;
  readonly stageNames: GridRow["stageNames"];
}) {
  return (
    <div
      data-testid="slide-row-metadata"
      className="flex w-6 min-w-0 flex-col justify-between gap-1 self-stretch"
    >
      <div data-testid="slide-row-metadata-top" className="flex flex-col items-end gap-1">
        <AuthorBadge author={author} />
        <RowStatusGlyph tone={tone} />
      </div>
      <div
        data-testid="slide-row-metadata-bottom"
        className="mt-auto flex flex-wrap items-end justify-end gap-0.5"
      >
        {showStages && <StageWatermarks stageNames={stageNames} />}
      </div>
    </div>
  );
}

function ItemRow({
  row,
  author,
  showStages,
  onRowActivate,
}: {
  readonly row: GridRow;
  readonly author: GridAuthor | undefined;
  readonly showStages: boolean;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}) {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const bodyRef = useRef<HTMLButtonElement>(null);
  const srLabel = toneSrLabel(row.tone, locale);
  const clampText = row.tone !== "at-risk" && row.tone !== "blocked" && row.tone !== "note";
  const { activatable, activate } = createRowActivation({
    editableRef: row.editableRef,
    onRowActivate,
  });
  // Keep the card at two lines; pointer hover exposes its status and full text.
  // The metadata rail cannot change the prose's stable left edge.
  const detailLines = (row.details ?? []).map(({ label, text }) =>
    t("rows.detailLine", { label, text }),
  );
  const tooltipText = [row.hoverLabel, row.text, ...detailLines].join("\n");
  return (
    <li
      onKeyDown={(event) => {
        if (!expanded || event.key !== "Escape") return;
        event.preventDefault();
        setExpanded(false);
        bodyRef.current?.focus();
      }}
      className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-stretch gap-x-1.5 rounded-md border px-2 py-1 text-compact leading-[1.3] ${TONE_BORDER[row.tone]}`}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <div data-testid="slide-row-content" className="min-w-0">
            {/* min-h = 2 lines at 13px x 1.3 line-height. */}
            <RowBody
              ariaLabel={
                expanded
                  ? t("rows.collapseDetailsAria", { hoverLabel: row.hoverLabel, text: row.text })
                  : t("rows.expandDetailsAria", { hoverLabel: row.hoverLabel, text: row.text })
              }
              controls={detailsId}
              expanded={expanded}
              clamp={clampText}
              onEdit={activatable ? activate : undefined}
              onToggle={() => setExpanded((current) => !current)}
              buttonRef={bodyRef}
            >
              {row.text}
              <span className="sr-only">{srLabel}</span>
            </RowBody>
            <RowDetails
              id={detailsId}
              row={row}
              expanded={expanded}
              activatable={activatable}
              onEdit={activate}
            />
          </div>
        </TooltipTrigger>
        <TooltipContent className="whitespace-pre-line">{tooltipText}</TooltipContent>
      </Tooltip>
      <RowMetadata
        author={author}
        tone={row.tone}
        showStages={showStages}
        stageNames={row.stageNames}
      />
    </li>
  );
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
}: {
  readonly rows: readonly GridRow[];
  readonly authorsById: ReadonlyMap<string, GridAuthor>;
  readonly showStages: boolean;
  readonly label: string;
  readonly columnKey?: GridColumnKey | undefined;
  readonly onRowActivate?: SlideRowActivateHandler | undefined;
}): JSX.Element {
  const t = useTranslations("siteSlides");
  if (rows.length === 0) {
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
