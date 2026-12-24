"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import type { CreateSeed } from "../../../shared/hooks/dialogs/editable-list-dialog.types";
import type { ItemColumn } from "../model/lead-submit-readiness/next-week-columns";

interface BoardColumnHeaderProps {
  readonly col: ItemColumn;
  readonly readOnly: boolean;
  // PRODUCT columns: hide per-column Add when the section-level button already
  // targets the sole product. Activity lanes always show Add (activity ≠ default parent).
  readonly showProductAdd: boolean;
  readonly onAdd: (seed: CreateSeed) => void;
}

function ColumnAddButton({ col, onAdd }: Pick<BoardColumnHeaderProps, "col" | "onAdd">) {
  const t = useTranslations("leadBoard");
  return (
    <Button
      type="button"
      variant="secondary"
      size="xs"
      onClick={() => {
        onAdd(
          col.parent.kind === "activity"
            ? { activityId: col.parent.id }
            : { productId: col.parent.id },
        );
      }}
      aria-label={t("board.addItemTo", { name: col.productName })}
    >
      {t("board.addShort")}
    </Button>
  );
}

export function BoardColumnHeader({
  col,
  readOnly,
  showProductAdd,
  onAdd,
}: BoardColumnHeaderProps): JSX.Element {
  const showAdd = !readOnly && (col.parent.kind === "activity" || showProductAdd);
  return (
    <div className="mb-3 flex min-w-0 items-center gap-2">
      {/* The label consumes remaining width; gap-2 keeps minimum separation
          from the fixed-size Add button. */}
      <div className="min-w-0 flex-1 truncate text-xs font-bold uppercase tracking-[0.1em] text-[var(--color-muted-foreground)]">
        {col.productName}
      </div>
      {showAdd && <ColumnAddButton col={col} onAdd={onAdd} />}
    </div>
  );
}
