"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import { ENTRY_ACTION_CLASS } from "../../../../shared/ui/layout/entry-action";
import { useFocusCancelWhenLocked } from "../inline-focus/use-focus-cancel-when-locked";

type CommonT = AppTranslator<"common">;

export function overviewWeekLabel(week: "current" | "next", tc: CommonT): string {
  return week === "current" ? tc("weeks.current") : tc("weeks.next");
}

function CancelButton({
  locked,
  onCancel,
}: {
  readonly locked: boolean;
  readonly onCancel: () => void;
}) {
  const tc = useTranslations("common");
  const cancelRef = useFocusCancelWhenLocked(locked);
  const onKeyDown = useFormKeys();
  return (
    <Button
      ref={cancelRef}
      type="button"
      variant="ghost"
      size="touch"
      onClick={onCancel}
      onKeyDown={onKeyDown}
    >
      {tc("actions.cancel")}
    </Button>
  );
}

export function InlineEditActions({
  saveBlocked,
  onCancel,
}: {
  readonly saveBlocked: boolean;
  readonly onCancel: () => void;
}): JSX.Element {
  const tc = useTranslations("common");
  const onKeyDown = useFormKeys();
  return (
    // The bar reaches the edges of the padded editor, so no field shows under or beside it.
    <div className="lead-item-actions sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t bg-popover p-4">
      <CancelButton locked={saveBlocked} onCancel={onCancel} />
      <Button
        type="submit"
        size="touch"
        className={ENTRY_ACTION_CLASS}
        disabled={saveBlocked}
        onKeyDown={onKeyDown}
      >
        {tc("actions.save")}
      </Button>
    </div>
  );
}

function inlineEditHint(
  confirmationOnly: boolean,
  hasAddAnother: boolean,
  t: AppTranslator<"leadOverview">,
): string {
  if (confirmationOnly) return t("ii.hn");
  if (hasAddAnother) return t("ii.ha");
  return t("ii.hs");
}

export function InlineEditHint({
  confirmationOnly,
  hasAddAnother,
}: {
  readonly confirmationOnly: boolean;
  readonly hasAddAnother: boolean;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <p
      className={`text-compact text-[var(--color-muted-foreground)] ${confirmationOnly ? "" : "hidden [@media(hover:hover)_and_(pointer:fine)]:block"}`}
    >
      {inlineEditHint(confirmationOnly, hasAddAnother, t)}
    </p>
  );
}
