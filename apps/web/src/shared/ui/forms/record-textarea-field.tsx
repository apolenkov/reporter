"use client";

import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type ReactNode, type RefObject, useEffect, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useFormKeys } from "../../lib/keyboard/form-keys";

interface RecordTextareaFieldProps {
  readonly id: string;
  readonly label: string;
  readonly required?: boolean | undefined;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly error?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly minHeightPx?: number | undefined;
  readonly focusOnMount?: boolean | undefined;
  readonly textareaRef?: RefObject<HTMLTextAreaElement | null> | undefined;
  readonly hint?: ReactNode;
  readonly characterLimit?: number | undefined;
  // A normalized payload may differ from the raw editable draft.
  readonly characterCount?: number | undefined;
  // Extra ids (space-separated) that describe the textarea besides limit/error.
  readonly describedBy?: string | undefined;
  // When true, wrapper and textarea take flex-1 to fill a multi-field column;
  // false for a lone field with no height to share.
  readonly fill?: boolean | undefined;
  readonly disabled?: boolean | undefined;
}

function FieldErrorMessage({ id, error }: { readonly id: string; readonly error: string }) {
  return (
    <p id={id} role="alert" className="mt-1 text-compact text-[var(--color-destructive)]">
      {error}
    </p>
  );
}

function useInitialTextareaFocus(
  focusOnMount: boolean,
  elementRef: RefObject<HTMLTextAreaElement | null>,
): void {
  useEffect(() => {
    if (!focusOnMount) return;
    elementRef.current?.focus();
  }, [focusOnMount, elementRef]);
}

const PX_PER_REM = 16;

// The prop counts px at the default text size; the field grows with the reader's text.
function minHeightStyle(
  minHeightPx: number | undefined,
): { readonly minHeight: string } | undefined {
  return minHeightPx === undefined ? undefined : { minHeight: `${minHeightPx / PX_PER_REM}rem` };
}

function limitState(
  value: string,
  limit: number | undefined,
  suppliedCount: number | undefined,
): { characterCount: number; overBy: number } {
  const characterCount = suppliedCount ?? Array.from(value).length;
  const overBy = limit === undefined ? 0 : Math.max(0, characterCount - limit);
  return { characterCount, overBy };
}

function FieldLabel({
  id,
  label,
  required,
}: {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
}) {
  return (
    <label
      className="mb-1 block text-compact font-semibold text-[var(--color-muted-foreground)]"
      htmlFor={id}
    >
      {label}
      {required ? " *" : ""}
    </label>
  );
}

interface CharacterLimitProps {
  readonly id: string;
  readonly count: number;
  readonly limit: number;
  readonly overBy: number;
}

function CharacterLimit({ id, count, limit, overBy }: CharacterLimitProps) {
  const t = useTranslations("leadRecords");
  return (
    <p
      id={id}
      className={`mt-1 text-compact ${
        overBy > 0 ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"
      }`}
    >
      {t("shared.forms.charCount", { count, limit })}
      {overBy > 0 ? t("shared.forms.overLimit", { over: overBy }) : ""}
    </p>
  );
}

// An absent part stays out of aria-describedby; no parts leave the attribute off.
function describedByIds(ids: readonly (string | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

// React writes the element into this ref (the caller's when given, else the
// field's own), so the focus effect only ever READS .current.
function useTextareaElement(
  textareaRef: RefObject<HTMLTextAreaElement | null> | undefined,
  focusOnMount: boolean,
): RefObject<HTMLTextAreaElement | null> {
  const ownRef = useRef<HTMLTextAreaElement | null>(null);
  const elementRef = textareaRef ?? ownRef;
  useInitialTextareaFocus(focusOnMount, elementRef);
  return elementRef;
}

interface FieldIds {
  readonly errorId: string;
  readonly limitId: string;
  readonly hintId: string;
}

const fieldIds = (id: string): FieldIds => ({
  errorId: `${id}-error`,
  limitId: `${id}-limit`,
  hintId: `${id}-hint`,
});

function textareaDescription(field: RecordTextareaFieldProps): string | undefined {
  const { errorId, limitId, hintId } = fieldIds(field.id);
  return describedByIds([
    field.hint ? hintId : undefined,
    field.characterLimit === undefined ? undefined : limitId,
    field.error ? errorId : undefined,
    field.describedBy,
  ]);
}

function FieldTextarea({
  textareaRef,
  isInvalid,
  ...field
}: RecordTextareaFieldProps & { readonly isInvalid: boolean }) {
  const { id, fill = true } = field;
  const elementRef = useTextareaElement(textareaRef, field.focusOnMount ?? false);
  const onKeyDown = useFormKeys();
  return (
    <Textarea
      id={id}
      name={id}
      autoComplete="off"
      ref={elementRef}
      required={field.required ?? false}
      disabled={field.disabled ?? false}
      aria-invalid={isInvalid ? "true" : "false"}
      aria-describedby={textareaDescription(field)}
      className={fill ? "block flex-1" : "block"}
      style={minHeightStyle(field.minHeightPx)}
      value={field.value}
      onChange={(e) => {
        field.onChange(e.target.value);
      }}
      placeholder={field.placeholder}
      onKeyDown={onKeyDown}
    />
  );
}

export function RecordTextareaField(props: RecordTextareaFieldProps): JSX.Element {
  const { id, label, value, error, hint, characterLimit, fill = true } = props;
  const { errorId, limitId, hintId } = fieldIds(id);
  const { characterCount, overBy } = limitState(value, characterLimit, props.characterCount);

  return (
    <div className={fill ? "flex flex-1 flex-col" : undefined}>
      <FieldLabel id={id} label={label} required={props.required ?? false} />
      {hint ? <div id={hintId}>{hint}</div> : null}
      <FieldTextarea {...props} isInvalid={Boolean(error) || overBy > 0} />
      {characterLimit !== undefined && (
        <CharacterLimit
          id={limitId}
          count={characterCount}
          limit={characterLimit}
          overBy={overBy}
        />
      )}
      {error && <FieldErrorMessage id={errorId} error={error} />}
    </div>
  );
}
