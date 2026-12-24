"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { createContext, type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { shortItemLabel } from "../../../../shared/lib/format/short-label";
import type { MeetingRecord } from "../../model/product-scope/meeting-slide-products";
import type { GridRowEditableRef } from "../../model/slide-grid-authors/slide-grid-rows";
import { useStateWord } from "./use-state-word";

export type SlideRowActivateHandler = (ref: GridRowEditableRef) => void;

/** Set by a deck whose reader may edit; without it the rows carry no control. */
export const RecordEditContext = createContext<SlideRowActivateHandler | undefined>(undefined);

// Lies over the corner of its row, so the text keeps the width the layout counted.
export function RecordEditButton({
  record,
}: {
  readonly record: MeetingRecord;
}): JSX.Element | null {
  const onEdit = useContext(RecordEditContext);
  const t = useTranslations("siteSlides");
  const tCommon = useTranslations("common");
  const word = useStateWord(record.tone);
  const { editableRef } = record;
  if (onEdit === undefined || editableRef === null) return null;
  return (
    <Button
      variant="bare"
      type="button"
      aria-label={t("rows.editAria", { hoverLabel: word, excerpt: shortItemLabel(record.text) })}
      onClick={() => {
        onEdit(editableRef);
      }}
      className="absolute top-0 right-0 rounded-sm border border-[var(--color-border)] bg-[var(--color-card)] px-[0.444em] text-[0.778em] font-semibold text-[var(--color-primary)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100 print:hidden"
    >
      {tCommon("actions.edit")}
    </Button>
  );
}
