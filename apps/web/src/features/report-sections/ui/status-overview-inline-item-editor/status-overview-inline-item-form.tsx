import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type ReactNode, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { FormKeysContext, useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import { matchesShortcut } from "../../../../shared/lib/keyboard/shortcut-registry";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { ProgressFields, StageFields, statusLabel } from "./status-overview-inline-item-fields";
import {
  fieldHelpers,
  type FieldProps,
  TextFields,
} from "./status-overview-inline-item-text-field";

function needsAdvanced({ value, view }: ItemComposerProps): boolean {
  const { nextStepText, status, pausedReason } = view.errors;
  return (
    [nextStepText, status, pausedReason].some(Boolean) ||
    (value.status === "paused" && !value.pausedReason.trim())
  );
}

interface ComposerFormProps extends Pick<ItemComposerProps, "target" | "view" | "onSubmit"> {
  readonly disabled: boolean;
  readonly children: ReactNode;
}

function ComposerForm({ target, view, onSubmit, disabled, children }: ComposerFormProps) {
  const t = useTranslations("leadOverview");
  return (
    <form
      aria-label={t("en.aa", {
        name: target.parent.name,
        week: target.week === "current" ? t("en.wc") : t("en.wn"),
      })}
      aria-busy={view.pending}
      className="min-w-0 space-y-3 rounded border border-[var(--color-border)] bg-[var(--color-background)] p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled) onSubmit("save");
      }}
    >
      <FormKeysContext
        value={(event) => {
          if (matchesShortcut(event, "saveAndAdd")) {
            event.preventDefault();
            if (!disabled) onSubmit("save-and-add-another");
          }
        }}
      >
        {children}
      </FormKeysContext>
    </form>
  );
}

function ComposerNotices({ target, view }: Pick<ItemComposerProps, "target" | "view">) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <>
      <p className="text-sm font-medium">
        {t("if.sl", {
          kind: target.parent.kind === "product" ? t("sh.p") : t("sh.a"),
          name: target.parent.name,
          week: target.week === "current" ? t("if.wc") : tc("weeks.next"),
          author: view.authorName,
        })}
      </p>
      {view.message && (
        <p role="alert" className="text-sm">
          {view.message}
        </p>
      )}
      {view.pending && (
        <p role="status" className="text-sm">
          {t("sh.sv2")}
        </p>
      )}
    </>
  );
}

function StatusLine({ target, value }: Pick<ItemComposerProps, "target" | "value">) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <p className="text-sm">
      {t("if.pl", { status: statusLabel(value.status, target.week, { t, tc }) })}
    </p>
  );
}

function DetailsToggle({
  id,
  expanded,
  onToggle,
}: {
  readonly id: string;
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  const t = useTranslations("leadOverview");
  const onKeyDown = useFormKeys();
  return (
    <Button
      type="button"
      variant="outline"
      size="touch"
      aria-expanded={expanded}
      aria-controls={`${id}-details`}
      onKeyDown={onKeyDown}
      onClick={onToggle}
    >
      {t("if.d")}
    </Button>
  );
}

function AdvancedSection(props: FieldProps) {
  const { target, value, id } = props;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const expanded = detailsOpen || needsAdvanced(props);
  return (
    <>
      <StatusLine target={target} value={value} />
      <DetailsToggle
        id={id}
        expanded={expanded}
        onToggle={() => {
          setDetailsOpen(!expanded);
        }}
      />
      {expanded && (
        <div id={`${id}-details`} className="space-y-3">
          <AdvancedFields {...props} />
          <ProgressFields {...props} />
        </div>
      )}
    </>
  );
}

export function StatusOverviewInlineItemForm(
  props: ItemComposerProps & { readonly requiresStages?: boolean },
): JSX.Element {
  const { target, view, onSubmit, onCancel } = props;
  const id = useId();
  const disabled = view.pending || !view.canSubmit;
  return (
    <ComposerForm {...{ target, view, onSubmit, disabled }}>
      <ComposerNotices target={target} view={view} />
      <TextFields {...props} id={id} />
      {props.requiresStages !== false && <StageFields {...props} id={id} />}
      <AdvancedSection {...props} id={id} />
      <ParentError message={view.errors.parent} />
      <Actions disabled={disabled} onCancel={onCancel} onSubmit={onSubmit} />
    </ComposerForm>
  );
}

function ParentError({ message }: { readonly message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm">
      {message}
    </p>
  ) : null;
}

interface ActionsProps extends Pick<ItemComposerProps, "onCancel" | "onSubmit"> {
  readonly disabled: boolean;
}

function Actions({ disabled, onCancel, onSubmit }: ActionsProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const onKeyDown = useFormKeys();
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="touch" onClick={onCancel} onKeyDown={onKeyDown}>
        {tc("actions.cancel")}
      </Button>
      <Button type="submit" size="touch" disabled={disabled} onKeyDown={onKeyDown}>
        {tc("actions.save")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="touch"
        disabled={disabled}
        onKeyDown={onKeyDown}
        onClick={() => {
          onSubmit("save-and-add-another");
        }}
      >
        {t("sh.sa")}
      </Button>
    </div>
  );
}

function AdvancedFields(props: FieldProps) {
  const t = useTranslations("leadOverview");
  const { value, view, onChange, id } = props;
  const { error, describedBy, fieldError } = fieldHelpers(view, id);
  const onKeyDown = useFormKeys();
  return (
    <>
      <label className="block space-y-2 text-sm">
        {t("sh.ns")}
        <Textarea
          name="nextStepText"
          value={value.nextStepText}
          aria-invalid={!!error("nextStepText")}
          aria-describedby={describedBy("nextStepText")}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            onChange({ ...value, nextStepText: event.target.value });
          }}
        />
      </label>
      {fieldError("nextStepText")}
    </>
  );
}
