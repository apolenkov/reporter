"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import { useFocusCancelWhenLocked } from "../inline-focus/use-focus-cancel-when-locked";

type CommonT = AppTranslator<"common">;

export function overviewWeekLabel(week: "current" | "next", tc: CommonT): string {
  return week === "current" ? tc("weeks.current") : tc("weeks.next");
}

interface WeekRadioProps {
  readonly week: "current" | "next";
  readonly active: boolean;
  readonly disabled: boolean;
  readonly onSelect: (week: "current" | "next") => void;
}

function WeekRadio({ week, active, disabled, onSelect }: WeekRadioProps) {
  const tc = useTranslations("common");
  const onKeyDown = useFormKeys();
  return (
    <label
      className={`inline-flex min-h-[var(--touch-target-min)] flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border px-2 text-center text-compact font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--color-ring)] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-(--opacity-disabled) ${active ? "border-primary bg-muted text-primary" : "border-[var(--color-border)] bg-[var(--color-card)] text-[var(--color-foreground)]"}`}
    >
      <input
        type="radio"
        name="overview-active-week"
        value={week}
        checked={active}
        disabled={disabled}
        onKeyDown={onKeyDown}
        onChange={() => {
          onSelect(week);
        }}
        className="sr-only"
      />
      {tc(week === "current" ? "weekTabs.current" : "weekTabs.next")}
    </label>
  );
}

export function ActiveWeekFieldset({
  week: activeWeek,
  onWeekChange,
  disabled,
}: {
  readonly week: "current" | "next";
  readonly onWeekChange: ((week: "current" | "next") => void) | undefined;
  readonly disabled: boolean;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!onWeekChange) return null;
  return (
    <fieldset>
      <legend className="text-compact font-semibold text-[var(--color-muted-foreground)]">
        {t("ii.aw")}
      </legend>
      <div role="radiogroup" aria-label={t("ii.aw")} className="mt-2 flex flex-wrap gap-2">
        {(["current", "next"] as const).map((week) => (
          <WeekRadio
            key={week}
            week={week}
            active={activeWeek === week}
            disabled={disabled}
            onSelect={onWeekChange}
          />
        ))}
      </div>
    </fieldset>
  );
}

function AddAnotherButton({
  onClick,
  disabled,
}: {
  readonly onClick: () => void;
  readonly disabled: boolean;
}) {
  const t = useTranslations("leadOverview");
  const onKeyDown = useFormKeys();
  return (
    <Button
      type="button"
      variant="outline"
      className="rounded-[var(--radius-md)]"
      size="touch"
      onClick={onClick}
      onKeyDown={onKeyDown}
      disabled={disabled}
    >
      {t("sh.sa")}
    </Button>
  );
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
  onSaveAndAddAnother,
}: {
  readonly saveBlocked: boolean;
  readonly onCancel: () => void;
  readonly onSaveAndAddAnother?: (() => void) | undefined;
}): JSX.Element {
  const tc = useTranslations("common");
  const onKeyDown = useFormKeys();
  return (
    // The bar reaches the edges of the padded editor, so no field shows under or beside it.
    <div className="lead-item-actions sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t bg-[var(--color-popover)] px-4 pb-4 pt-3">
      <CancelButton locked={saveBlocked} onCancel={onCancel} />
      <Button
        type="submit"
        size="touch"
        className="rounded-[var(--radius-md)]"
        disabled={saveBlocked}
        onKeyDown={onKeyDown}
      >
        {tc("actions.save")}
      </Button>
      {onSaveAndAddAnother ? (
        <AddAnotherButton onClick={onSaveAndAddAnother} disabled={saveBlocked} />
      ) : null}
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
