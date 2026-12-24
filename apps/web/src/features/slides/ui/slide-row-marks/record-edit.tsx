"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Pencil } from "lucide-react";
import { createContext, type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { shortItemLabel } from "../../../../shared/lib/format/short-label";
import type { MeetingRecord } from "../../model/product-scope/meeting-slide-products";
import type { GridRowEditableRef } from "../../model/slide-grid-authors/slide-grid-rows";

export type SlideRowActivateHandler = (ref: GridRowEditableRef) => void;

/** Set by a deck whose reader may edit; without it the rows carry no control. */
export const RecordEditContext = createContext<SlideRowActivateHandler | undefined>(undefined);

// Under a mouse it lies over the corner of its row, so the text keeps the width the
// layout counted. A finger sees it always, so it may not cover text: a stacked slide
// gives it its own place, a wide one an icon in the space right of the row.
const PLACE = [
  "absolute top-0 right-0 opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
  "pointer-coarse:static pointer-coarse:ml-auto pointer-coarse:flex pointer-coarse:items-center pointer-coarse:w-fit pointer-coarse:shrink-0 pointer-coarse:self-end pointer-coarse:min-h-(--touch-target-min) pointer-coarse:opacity-100",
  "@5xl:pointer-coarse:absolute @5xl:pointer-coarse:right-auto @5xl:pointer-coarse:left-full @5xl:pointer-coarse:w-[2em] @5xl:pointer-coarse:justify-center @5xl:pointer-coarse:px-0",
].join(" ");

export function RecordEditButton({
  record,
}: {
  readonly record: MeetingRecord;
}): JSX.Element | null {
  const onEdit = useContext(RecordEditContext);
  const t = useTranslations("siteSlides");
  const tCommon = useTranslations("common");
  const { editableRef } = record;
  if (onEdit === undefined || editableRef === null) return null;
  return (
    <Button
      variant="bare"
      type="button"
      aria-label={t("rows.editAria", {
        hoverLabel: record.stateWord,
        excerpt: shortItemLabel(record.text),
      })}
      onClick={() => {
        onEdit(editableRef);
      }}
      className={`${PLACE} rounded-sm border border-[var(--color-border)] bg-[var(--color-card)] px-[0.444em] text-scene-note font-semibold text-[var(--color-primary)] print:hidden`}
    >
      <Pencil className="hidden size-[1em] @5xl:pointer-coarse:block" aria-hidden="true" />
      <span className="@5xl:pointer-coarse:hidden">{tCommon("actions.edit")}</span>
    </Button>
  );
}
