"use client";

import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type ReactNode, type RefObject, useEffect, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";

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

export function RecordTextareaField({
  id,
  label,
  required = false,
  value,
  onChange,
  error,
  placeholder,
  minHeightPx,
  focusOnMount = false,
  textareaRef,
  hint,
  characterLimit,
  characterCount: count,
  describedBy,
  fill = true,
  disabled = false,
}: RecordTextareaFieldProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const errorId = `${id}-error`;
  const limitId = `${id}-limit`;
  const hintId = `${id}-hint`;
  const ownRef = useRef<HTMLTextAreaElement | null>(null);
  // React writes the element into this ref (the caller's when given, else the
  // field's own), so the focus effect only ever READS .current.
  const elementRef = textareaRef ?? ownRef;
  useInitialTextareaFocus(focusOnMount, elementRef);
  const { characterCount, overBy } = limitState(value, characterLimit, count);
  const isInvalid = Boolean(error) || overBy > 0;

  return (
    <div className={fill ? "flex flex-1 flex-col" : undefined}>
      <label
        className="mb-1 block text-compact font-semibold text-[var(--color-muted-foreground)]"
        htmlFor={id}
      >
        {label}
        {required ? " *" : ""}
      </label>
      {hint ? <div id={hintId}>{hint}</div> : null}
      <Textarea
        id={id}
        name={id}
        autoComplete="off"
        ref={elementRef}
        required={required}
        disabled={disabled}
        aria-invalid={isInvalid ? "true" : "false"}
        aria-describedby={
          [
            hint ? hintId : undefined,
            characterLimit === undefined ? undefined : limitId,
            error ? errorId : undefined,
            describedBy,
          ]
            .filter(Boolean)
            .join(" ") || undefined
        }
        className={fill ? "flex-1" : undefined}
        style={minHeightStyle(minHeightPx)}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder={placeholder}
      />
      {characterLimit !== undefined && (
        <p
          id={limitId}
          className={`mt-1 text-compact ${
            overBy > 0 ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"
          }`}
        >
          {t("shared.forms.charCount", { count: characterCount, limit: characterLimit })}
          {overBy > 0 ? t("shared.forms.overLimit", { over: overBy }) : ""}
        </p>
      )}
      {error && <FieldErrorMessage id={errorId} error={error} />}
    </div>
  );
}
