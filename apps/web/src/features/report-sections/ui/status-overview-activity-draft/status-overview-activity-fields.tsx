import {
  hasVisibleText,
  INVISIBLE_TEXT_MESSAGE,
  MAX_ACTIVITY_NAME_LENGTH,
  SAFE_TEXT_MAX_LENGTH,
} from "@weeklyreport/shared";
import { Pencil } from "lucide-react";
import { type ReactElement, useEffect, useRef, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { useInlineEditUnloadGuard } from "../status-overview/use-inline-edit-unload-guard";
import { activityDraftDirty, normalize } from "./status-overview-activity-draft";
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

// Lengths are checked on the trimmed value, as the save schema trims it. Blank
// clears the field; invisible-only text is refused, as the save schema does.
function limitError(
  label: string,
  value: string,
  limit: number,
  t: ReturnType<typeof createTranslatorFor<"leadOverview">>,
): string | undefined {
  const trimmed = value.trim();
  if (trimmed !== "" && !hasVisibleText(trimmed)) return INVISIBLE_TEXT_MESSAGE;
  return trimmed.length > limit ? t("dr.tl", { label, limit }) : undefined;
}

interface ActivityFieldErrors {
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
  const titleError = limitError(t("dr.wt"), title, MAX_ACTIVITY_NAME_LENGTH, t);
  const descriptionError = limitError(t("sh.d"), description, SAFE_TEXT_MAX_LENGTH, t);
  return {
    titleError,
    descriptionError,
    invalid: titleError !== undefined || descriptionError !== undefined,
  };
}

interface ActivityFieldsDraft {
  readonly title: string;
  readonly description: string;
  readonly dirty: boolean;
  readonly stale: boolean;
  readonly editTitle: (next: string) => void;
  readonly editDescription: (next: string) => void;
  readonly markClean: () => void;
  readonly reset: () => void;
  readonly cancel: () => void;
}

export function useActivityFieldsDraft(
  activityId: string,
  values: StatusOverviewActivityFieldsValue,
  onPendingChange: ((activityId: string, pending: boolean) => void) | undefined,
): ActivityFieldsDraft {
  const [title, setTitle] = useState(values.titleOverride ?? "");
  const [description, setDescription] = useState(values.description ?? "");
  const [dirty, setDirty] = useState(false);
  const [authoritativeValues, setAuthoritativeValues] = useState({
    titleOverride: normalize(values.titleOverride ?? ""),
    description: normalize(values.description ?? ""),
  });
  const authoritativeTitle = normalize(values.titleOverride ?? "");
  const authoritativeDescription = normalize(values.description ?? "");
  const changed =
    authoritativeValues.titleOverride !== authoritativeTitle ||
    authoritativeValues.description !== authoritativeDescription;
  useInlineEditUnloadGuard(dirty);
  // A pending edit belongs to its original pair, even after a server reseed.
  if (!dirty && changed) {
    setAuthoritativeValues({
      titleOverride: authoritativeTitle,
      description: authoritativeDescription,
    });
    setTitle(values.titleOverride ?? "");
    setDescription(values.description ?? "");
  }
  useEffect(() => () => onPendingChange?.(activityId, false), [activityId, onPendingChange]);

  const setDraftDirty = (next: boolean): void => {
    setDirty(next);
    onPendingChange?.(activityId, next);
  };

  const reset = (): void => {
    // An already-empty title is unchanged: Reset must not arm a pending edit.
    if (title === "") return;
    setTitle("");
    setDraftDirty(true);
  };

  const cancel = (): void => {
    setTitle(values.titleOverride ?? "");
    setDescription(values.description ?? "");
    setDraftDirty(false);
  };

  return {
    title,
    description,
    dirty,
    stale: dirty && changed,
    editTitle: (next: string) => {
      setTitle(next);
      setDraftDirty(activityDraftDirty(authoritativeValues, next, description));
    },
    editDescription: (next: string) => {
      setDescription(next);
      setDraftDirty(activityDraftDirty(authoritativeValues, title, next));
    },
    markClean: () => setDraftDirty(false),
    reset,
    cancel,
  };
}

export function ActivityTitleField({
  activityId,
  value,
  placeholder,
  error,
  onChange,
}: {
  readonly activityId: string;
  readonly value: string;
  readonly placeholder: string;
  readonly error: string | undefined;
  readonly onChange: (next: string) => void;
}): ReactElement | null {
  const t = useTranslations("leadOverview");
  return (
    <label className="block text-compact font-medium text-[var(--color-muted-foreground)]">
      {t("dr.wt")}
      <input
        type="text"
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
        className="mt-1 block min-h-[var(--touch-target-min)] w-full rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-card)] px-2 py-1 text-sm text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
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
}: {
  readonly activityId: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (next: string) => void;
}): ReactElement | null {
  const t = useTranslations("leadOverview");
  return (
    <label className="block text-compact font-medium text-[var(--color-muted-foreground)]">
      {t("sh.d")}
      <textarea
        name={`activity-description-${activityId}`}
        autoComplete="off"
        value={value}
        rows={2}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        aria-invalid={error !== undefined}
        aria-describedby={
          error === undefined ? undefined : `activity-description-error-${activityId}`
        }
        data-testid={`activity-description-${activityId}`}
        className="mt-1 block min-h-[var(--touch-target-min)] w-full resize-none rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-card)] px-2 py-1 text-sm text-[var(--color-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      />
      <FieldError id={`activity-description-error-${activityId}`} message={error} />
    </label>
  );
}

export function ActivityFieldActions({
  activityId,
  dirty,
  invalid,
  descriptionId,
  onCancel,
  onReset,
}: {
  readonly activityId: string;
  readonly dirty: boolean;
  readonly invalid: boolean;
  readonly descriptionId?: string | undefined;
  readonly onCancel: () => void;
  readonly onReset: () => void;
}): ReactElement | null {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      <button
        type="submit"
        disabled={!dirty || invalid}
        aria-describedby={descriptionId}
        data-testid={`activity-fields-save-${activityId}`}
        className="inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
      >
        {t("dr.sv")}
      </button>
      <button
        type="button"
        onClick={onCancel}
        data-testid={`activity-fields-cancel-${activityId}`}
        className="inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-sm)] px-2 text-compact text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
      >
        {tc("actions.cancel")}
      </button>
      <button
        type="button"
        onClick={onReset}
        data-testid={`activity-fields-reset-${activityId}`}
        className="inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-sm)] px-2 text-compact text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        {t("dr.rs")}
      </button>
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
  if (disclosure.isOpen(activityId)) return null;
  return (
    <button
      ref={disclosure.buttonRef(activityId)}
      type="button"
      aria-label={t("dr.ef", { name })}
      data-testid={`activity-fields-edit-${activityId}`}
      onClick={() => disclosure.setOpen(activityId, true)}
      className="inline-flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] items-center justify-center rounded-[var(--radius-sm)] text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      <Pencil aria-hidden="true" className="size-4" />
    </button>
  );
}
