import { Button } from "@weeklyreport/ui/components/ui/button";
import { Checkbox, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX, RefObject } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import type { ItemComposerProps, RiskComposerProps } from "../../model/contextual-entry-contract";
import { useFocusOnMount } from "../status-overview/use-focus-on-mount";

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
  return (
    <>
      <label className="block space-y-1 text-sm">
        {t("sh.d")}
        <Textarea
          ref={description}
          name="text"
          required
          value={value.text}
          aria-invalid={!!error("text")}
          aria-describedby={describedBy("text")}
          onChange={(event) => {
            onChange({ ...value, text: event.target.value });
          }}
        />
      </label>
      {fieldError("text")}
    </>
  );
}

export function InlineRecordTextField({
  id,
  name,
  label,
  required,
  compact,
  value,
  error,
  pending,
  inputRef,
  onTextChange,
}: {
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
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const suffix = compact ? t("rf.rb") : t("rf.od");
  return (
    <label className="grid min-w-0 gap-1 text-sm">
      <span>
        <span className="font-medium">{label}</span>
        {!required && (
          <span className="text-xs text-[var(--color-muted-foreground)]">{suffix}</span>
        )}
      </span>
      <Textarea
        ref={inputRef}
        name={name}
        aria-label={label}
        required={required}
        rows={compact ? 1 : 2}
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

export function InlineRecordOwnedStages({
  stageNames,
  view,
  id,
  onStagesChange,
}: {
  readonly stageNames: readonly string[];
  readonly view: SharedRecordView;
  readonly id: string;
  readonly onStagesChange: (next: readonly string[]) => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const stages = [...new Set([...view.eligibleStages, ...stageNames])];
  return (
    <fieldset
      className="flex min-w-0 flex-wrap gap-2 text-sm"
      aria-invalid={Boolean(view.errors.stageNames)}
      aria-describedby={view.errors.stageNames ? `${id}-stages` : undefined}
    >
      <legend>{t("sh.st")}</legend>
      {view.eligibleStages.length === 0 && <p>{t("rf.no")}</p>}
      {stages.map((stage) => (
        <label
          key={stage}
          className="relative inline-flex min-h-11 cursor-pointer items-center rounded-md border border-border px-3 text-sm has-checked:border-primary has-checked:bg-muted has-checked:text-primary has-focus-visible:ring-2 [overflow-wrap:anywhere] hyphens-auto"
        >
          <Checkbox
            className="absolute inset-0 size-full cursor-pointer opacity-0"
            name="stageNames"
            value={stage}
            checked={stageNames.includes(stage)}
            disabled={view.pending}
            onChange={(event) => {
              onStagesChange(
                event.target.checked
                  ? [...stageNames, stage]
                  : stageNames.filter((name) => name !== stage),
              );
            }}
          />
          {stageDisplayName(stage, locale)}
          {!view.eligibleStages.includes(stage) && t("rf.nl")}
        </label>
      ))}
      {view.errors.stageNames && <p id={`${id}-stages`}>{view.errors.stageNames}</p>}
    </fieldset>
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
    <div className="flex flex-wrap gap-2">
      <Button type="submit" size="touch" disabled={!view.canSubmit || view.pending}>
        {saveLabel}
      </Button>
      <Button type="button" variant="outline" size="touch" onClick={onCancel}>
        {view.cancelLabel ?? tc("actions.cancel")}
      </Button>
    </div>
  );
}
