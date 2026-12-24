import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, ReactNode, RefObject } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { shortItemLabel } from "../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import type { GridAuthor, GridRow } from "../../model/slide-grid-authors/slide-grid-model";
import { AuthorBadge, RowStatusGlyph, StageWatermarks } from "./slide-row-marks";

interface RowBodyProps {
  readonly ariaLabel: string;
  readonly controls: string;
  readonly expanded: boolean;
  readonly clamp: boolean;
  readonly onEdit: (() => void) | undefined;
  readonly onToggle: () => void;
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly children: ReactNode;
}

// The prose is the disclosure for every row. Editable rows retain deliberate
// double-click editing and gain an explicit keyboard path after expansion.
export function RowBody({ buttonRef, expanded, ...props }: RowBodyProps): JSX.Element {
  // Current work and Next focus keep the compact two-line clamp on desktop
  // (four lines on phones); Risks and Decisions always show their full text.
  const clampClass = props.clamp ? "line-clamp-4 md:line-clamp-2 print:line-clamp-none" : "";
  const bodyClassName = `${expanded ? "" : clampClass} min-h-8.5 whitespace-normal break-words hyphens-auto`;
  return (
    <Button
      variant="bare"
      ref={buttonRef}
      type="button"
      // The button is the record itself, so paper keeps it and shows it in full.
      data-print-content="true"
      aria-controls={props.controls}
      aria-expanded={expanded}
      aria-label={props.ariaLabel}
      onClick={props.onToggle}
      onDoubleClick={props.onEdit}
      className={`${bodyClassName} w-full rounded-sm text-left`}
    >
      {props.children}
    </Button>
  );
}

function RowEditButton({ row, onEdit }: { readonly row: GridRow; readonly onEdit: () => void }) {
  const t = useTranslations("siteSlides");
  const tCommon = useTranslations("common");
  return (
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
  );
}

function RowFacts({ row }: { readonly row: GridRow }) {
  const t = useTranslations("siteSlides");
  const locale = useAppLocale();
  return (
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
    </>
  );
}

interface RowDetailsProps {
  readonly id: string;
  readonly row: GridRow;
  readonly expanded: boolean;
  readonly activatable: boolean;
  readonly onEdit: () => void;
}

export function RowDetails({
  id,
  row,
  expanded,
  activatable,
  onEdit,
}: RowDetailsProps): JSX.Element {
  return (
    <div
      id={id}
      hidden={!expanded}
      className="mt-1 space-y-1 border-t border-current/15 pt-1 text-compact"
    >
      {expanded && (
        <>
          <RowFacts row={row} />
          {activatable && <RowEditButton row={row} onEdit={onEdit} />}
        </>
      )}
    </div>
  );
}

interface RowMetadataProps {
  readonly author: GridAuthor | undefined;
  readonly tone: GridRow["tone"];
  readonly showStages: boolean;
  readonly stageNames: GridRow["stageNames"];
}

export function RowMetadata({
  author,
  tone,
  showStages,
  stageNames,
}: RowMetadataProps): JSX.Element {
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
