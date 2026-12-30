import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type RefObject, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import { ENTRY_ACTION_CLASS } from "../../../../shared/ui/layout/entry-action";
import type { ItemComposerProps, RiskComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../inline-focus/use-focus-on-mount";
import { StageSelectionLabel, StageToggles } from "../overview-record-context/overview-stages";

type SharedRecordView = RiskComposerProps["view"];

export type FieldProps = ItemComposerProps & { readonly id: string };
export function fieldHelpers(
  view: ItemComposerProps["view"],
  id: string,
): {
  error: (field: string) => string | undefined;
  describedBy: (field: string) => string | undefined;
  fieldError: (field: string) => JSX.Element | null;
} {
  const error = (field: string) => view.errors[field];
  const describedBy = (field: string) => (error(field) ? `${id}-${field}-error` : undefined);
  const fieldError = (field: string) =>
    error(field) ? (
      <p id={`${id}-${field}-error`} className="text-sm text-destructive">
        {error(field)}
      </p>
    ) : null;
  return { error, describedBy, fieldError };
}

export function TextFields(props: FieldProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { value, view, onChange, id } = props;
  const description = useFocusOnMount<HTMLTextAreaElement>();
  const { error, describedBy, fieldError } = fieldHelpers(view, id);
  const onKeyDown = useFormKeys();
  return (
    <>
      <label className="block space-y-2 text-sm">
        {t("sh.d")}
        <Textarea
          ref={description}
          name="text"
          required
          value={value.text}
          aria-invalid={!!error("text")}
          aria-describedby={describedBy("text")}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            onChange({ ...value, text: event.target.value });
          }}
        />
      </label>
      {fieldError("text")}
    </>
  );
}

function RecordFieldCaption({
  label,
  required,
  compact,
}: {
  readonly label: string;
  readonly required: boolean;
  readonly compact: boolean;
}) {
  const t = useTranslations("leadOverview");
  const suffix = compact ? t("rf.rb") : t("rf.od");
  return (
    <span className="text-compact text-muted-foreground">
      <span className="font-semibold">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </span>
      {!required && <span className="text-xs text-[var(--color-muted-foreground)]">{suffix}</span>}
    </span>
  );
}

interface InlineRecordTextFieldProps {
  readonly id: string;
  readonly name: string;
  readonly label: string;
  readonly required: boolean;
  readonly compact: boolean;
  readonly value: string;
  readonly error?: string | undefined;
  readonly pending: boolean;
  readonly inputRef?: RefObject<HTMLTextAreaElement | null>;
  readonly onTextChange: (next: string) => void;
}

export function InlineRecordTextField(props: InlineRecordTextFieldProps): JSX.Element {
  const { id, name, label, required, compact, value, error, inputRef, pending, onTextChange } =
    props;
  return (
    <label className="grid min-w-0 gap-2 text-sm">
      <RecordFieldCaption label={label} required={required} compact={compact} />
      <Textarea
        ref={inputRef}
        name={name}
        aria-label={label}
        required={required}
        className={compact ? "block min-h-18" : "block"}
        rows={2}
        value={value}
        disabled={pending}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-${name}` : undefined}
        onChange={(event) => {
          onTextChange(event.target.value);
        }}
      />
      {error && (
        <span id={`${id}-${name}`} className="text-compact text-[var(--color-destructive)]">
          {error}
        </span>
      )}
    </label>
  );
}

function StageError({ id, message }: { readonly id: string; readonly message: string }) {
  return (
    <p className="text-compact text-destructive" id={`${id}-stages`}>
      {message}
    </p>
  );
}

interface OwnedStageProps {
  readonly stageNames: readonly string[];
  readonly view: SharedRecordView;
  readonly onStagesChange: (next: readonly string[]) => void;
}

export function InlineRecordOwnedStages(
  props: OwnedStageProps & { readonly id: string },
): JSX.Element {
  const { stageNames, view, id, onStagesChange } = props;
  const t = useTranslations("leadOverview");

  return (
    <fieldset
      className="min-w-0 space-y-2 text-sm"
      aria-invalid={Boolean(view.errors.stageNames)}
      aria-describedby={view.errors.stageNames ? `${id}-stages` : undefined}
    >
      <StageSelectionLabel selected={stageNames} />
      {view.eligibleStages.length === 0 && <p>{t("rf.no")}</p>}
      <StageToggles
        owned={view.eligibleStages}
        selected={stageNames}
        disabled={view.pending}
        allowEmpty
        onChange={onStagesChange}
      />
      {view.errors.stageNames && <StageError id={id} message={view.errors.stageNames} />}
    </fieldset>
  );
}

interface RecordDetails {
  readonly alwaysOpen: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}

// Optional details open by default on request, or once one of them is refused.
export function useRecordDetails(
  view: SharedRecordView,
  detailErrors: readonly (string | undefined)[],
): RecordDetails {
  const alwaysOpen = view.defaultDetailsOpen === true;
  const [detailsOpen, setDetailsOpen] = useState(alwaysOpen);
  if (detailErrors.some(Boolean) && !detailsOpen) setDetailsOpen(true);
  const expanded = alwaysOpen || detailsOpen;
  const onToggle = () => {
    setDetailsOpen(!expanded);
  };
  return { alwaysOpen, expanded, onToggle };
}

export function InlineRecordDisclosure({
  id,
  expanded,
  hint,
  label,
  onToggle,
}: {
  readonly id: string;
  readonly expanded: boolean;
  readonly hint: string;
  readonly label: string;
  readonly onToggle: () => void;
}): JSX.Element {
  return (
    <>
      <p className="text-sm text-[var(--color-muted-foreground)]">{hint}</p>
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-expanded={expanded}
        aria-controls={`${id}-details`}
        onClick={onToggle}
      >
        {label}
      </Button>
    </>
  );
}

export function InlineRecordActions({
  saveLabel,
  view,
  onCancel,
}: {
  readonly saveLabel: string;
  readonly view: SharedRecordView;
  readonly onCancel: () => void;
}): JSX.Element {
  const tc = useTranslations("common");
  return (
    <div className="lead-item-actions -mx-4 flex shrink-0 flex-wrap justify-end gap-2 border-t bg-popover px-4 pt-4">
      <Button type="button" variant="ghost" size="touch" onClick={onCancel}>
        {view.cancelLabel ?? tc("actions.cancel")}
      </Button>
      <Button
        type="submit"
        size="touch"
        className={ENTRY_ACTION_CLASS}
        disabled={!view.canSubmit || view.pending}
      >
        {view.compactContext ? tc("actions.save") : saveLabel}
      </Button>
    </div>
  );
}
