import {
  hasVisibleText,
  INVISIBLE_TEXT_MESSAGE,
  MAX_ACTIVITY_NAME_LENGTH,
  SAFE_TEXT_MAX_LENGTH,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Input, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Pencil } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { ENTRY_ACTION_CLASS } from "../../../../shared/ui/layout/entry-action";
import { FieldError } from "./status-overview-additional-updates";

export interface StatusOverviewActivityFieldsValue {
  readonly titleOverride: string | null;
  readonly description: string | null;
  readonly catalogueName: string;
}

export interface StatusOverviewActivityFieldsChange {
  readonly titleOverride: string | null;
  readonly description: string | null;
}

interface LimitedField {
  readonly label: string;
  readonly value: string;
  readonly limit: number;
}

// Lengths are checked on the trimmed value, as the save schema trims it. Blank
// clears the field; invisible-only text is refused, as the save schema does.
function limitError(
  { label, value, limit }: LimitedField,
  t: AppTranslator<"leadOverview">,
): string | undefined {
  const trimmed = value.trim();
  if (trimmed !== "" && !hasVisibleText(trimmed)) return INVISIBLE_TEXT_MESSAGE;
  return trimmed.length > limit ? t("dr.tl", { label, limit }) : undefined;
}

export interface ActivityFieldErrors {
  readonly titleError: string | undefined;
  readonly descriptionError: string | undefined;
  readonly invalid: boolean;
}

export function activityFieldErrors(
  title: string,
  description: string,
  locale: AppLocale = "en",
): ActivityFieldErrors {
  const t = createTranslatorFor(locale, "leadOverview");
  const titleError = limitError(
    { label: t("dr.wt"), value: title, limit: MAX_ACTIVITY_NAME_LENGTH },
    t,
  );
  const descriptionError = limitError(
    { label: t("sh.d"), value: description, limit: SAFE_TEXT_MAX_LENGTH },
    t,
  );
  return {
    titleError,
    descriptionError,
    invalid: titleError !== undefined || descriptionError !== undefined,
  };
}

interface ActivityInputProps {
  readonly activityId: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (next: string) => void;
}

export function ActivityTitleField({
  activityId,
  value,
  placeholder,
  error,
  onChange,
}: ActivityInputProps & { readonly placeholder: string }): ReactElement | null {
  const t = useTranslations("leadOverview");
  return (
    <label className="grid min-w-0 gap-2 text-compact font-semibold text-muted-foreground">
      {t("dr.wt")}
      <Input
        type="text"
        className="min-h-11 font-normal"
        name={`activity-title-${activityId}`}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : `activity-title-error-${activityId}`}
        data-testid={`activity-title-${activityId}`}
      />
      <FieldError id={`activity-title-error-${activityId}`} message={error} />
    </label>
  );
}

export function ActivityDescriptionField({
  activityId,
  value,
  error,
  onChange,
}: ActivityInputProps): ReactElement | null {
  const t = useTranslations("leadOverview");
  const errorId = `activity-description-error-${activityId}`;
  return (
    <label className="grid min-w-0 gap-2 text-compact font-semibold text-muted-foreground">
      {t("sh.d")}
      <Textarea
        name={`activity-description-${activityId}`}
        autoComplete="off"
        value={value}
        rows={2}
        className="min-h-11 resize-none font-normal"
        onChange={(event) => {
          onChange(event.target.value);
        }}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : errorId}
        data-testid={`activity-description-${activityId}`}
      />
      <FieldError id={errorId} message={error} />
    </label>
  );
}

const WEEKLY_ACTION_SIZE = "max-md:grow max-md:basis-28";

interface DiscardActionsProps {
  readonly activityId: string;
  readonly onCancel: () => void;
  readonly onReset: () => void;
}

function DiscardActions({ activityId, onCancel, onReset }: DiscardActionsProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <>
      <Button
        type="button"
        variant="bare"
        className="me-auto max-md:basis-full min-h-11 text-left text-compact text-primary underline-offset-4 hover:underline"
        onClick={onReset}
        data-testid={`activity-fields-reset-${activityId}`}
      >
        {t("dr.rs")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        className={WEEKLY_ACTION_SIZE}
        size="touch"
        onClick={onCancel}
        data-testid={`activity-fields-cancel-${activityId}`}
      >
        {tc("actions.cancel")}
      </Button>
    </>
  );
}

export function ActivityFieldActions({
  activityId,
  dirty,
  invalid,
  descriptionId,
  onCancel,
  onReset,
}: DiscardActionsProps & {
  readonly dirty: boolean;
  readonly invalid: boolean;
  readonly descriptionId?: string | undefined;
}): ReactElement | null {
  const t = useTranslations("leadOverview");
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <DiscardActions activityId={activityId} onCancel={onCancel} onReset={onReset} />
      <Button
        type="submit"
        className={`${ENTRY_ACTION_CLASS} ${WEEKLY_ACTION_SIZE}`}
        size="touch"
        disabled={!dirty || invalid}
        aria-describedby={descriptionId}
        data-testid={`activity-fields-save-${activityId}`}
      >
        {t("dr.sv")}
      </Button>
    </div>
  );
}

export interface ActivityFieldsDisclosure {
  readonly isOpen: (id: string) => boolean;
  readonly setOpen: (id: string, next: boolean) => void;
  readonly buttonRef: (id: string) => (element: HTMLButtonElement | null) => void;
}

/** Which Activities have their weekly fields open, plus focus return to the edit control. */
export function useActivityFieldsDisclosure(): ActivityFieldsDisclosure {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const returnFocusTo = useRef<string | null>(null);
  useEffect(() => {
    if (returnFocusTo.current === null) return;
    buttons.current.get(returnFocusTo.current)?.focus();
    returnFocusTo.current = null;
  }, [open]);
  return {
    isOpen: (id: string): boolean => open.has(id),
    setOpen: (id: string, next: boolean): void => {
      if (!next) returnFocusTo.current = id;
      setOpen((current) => {
        const updated = new Set(current);
        if (next) updated.add(id);
        else updated.delete(id);
        return updated;
      });
    },
    buttonRef: (id: string) => (element: HTMLButtonElement | null) => {
      if (element) buttons.current.set(id, element);
      else buttons.current.delete(id);
    },
  };
}

export function ActivityFieldsEditButton({
  activityId,
  name,
  disclosure,
}: {
  readonly activityId: string;
  readonly name: string;
  readonly disclosure: ActivityFieldsDisclosure;
}): ReactElement | null {
  const t = useTranslations("leadOverview");
  if (disclosure.isOpen(activityId))
    return <span aria-hidden="true" className="size-11 shrink-0" />;
  return (
    <Button
      variant="ghost"
      size="icon-touch"
      ref={disclosure.buttonRef(activityId)}
      type="button"
      aria-label={t("dr.ef", { name })}
      title={t("dr.ef", { name })}
      data-testid={`activity-fields-edit-${activityId}`}
      onClick={() => {
        disclosure.setOpen(activityId, true);
      }}
    >
      <Pencil aria-hidden="true" className="size-4" />
    </Button>
  );
}
