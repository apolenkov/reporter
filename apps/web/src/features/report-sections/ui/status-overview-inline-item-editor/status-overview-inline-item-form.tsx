import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, type ReactNode, useId, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { matchesShortcut } from "../../../../shared/lib/keyboard/shortcut-registry";
import { useDelegatedKeydown } from "../../../../shared/lib/keyboard/use-delegated-keydown";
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
  const formRef = useRef<HTMLFormElement>(null);
  useDelegatedKeydown(formRef, (event) => {
    if (matchesShortcut(event, "saveAndAdd")) {
      event.preventDefault();
      if (!disabled) onSubmit("save-and-add-another");
    }
  });
  return (
    <form
      ref={formRef}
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
      {children}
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

function AdvancedSection(props: FieldProps) {
  const t = useTranslations("leadOverview");
  const { target, value, id } = props;
  const [detailsOpen, setDetailsOpen] = useState(false);
  const expanded = detailsOpen || needsAdvanced(props);
  return (
    <>
      <StatusLine target={target} value={value} />
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-expanded={expanded}
        aria-controls={`${id}-details`}
        onClick={() => {
          setDetailsOpen(!expanded);
        }}
      >
        {t("if.d")}
      </Button>
      {expanded && (
        <div id={`${id}-details`} className="space-y-3">
          <AdvancedFields {...props} />
          <ProgressFields {...props} />
        </div>
      )}
    </>
  );
}

export function StatusOverviewInlineItemForm(props: ItemComposerProps): JSX.Element {
  const { target, view, onSubmit, onCancel } = props;
  const id = useId();
  const disabled = view.pending || !view.canSubmit;
  return (
    <ComposerForm {...{ target, view, onSubmit, disabled }}>
      <ComposerNotices target={target} view={view} />
      <TextFields {...props} id={id} />
      <StageFields {...props} id={id} />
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
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="touch" onClick={onCancel}>
        {tc("actions.cancel")}
      </Button>
      <Button type="submit" size="touch" disabled={disabled}>
        {tc("actions.save")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="touch"
        disabled={disabled}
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
  return (
    <>
      <label className="block space-y-1 text-sm">
        {t("sh.ns")}
        <Textarea
          name="nextStepText"
          value={value.nextStepText}
          aria-invalid={!!error("nextStepText")}
          aria-describedby={describedBy("nextStepText")}
          onChange={(event) => {
            onChange({ ...value, nextStepText: event.target.value });
          }}
        />
      </label>
      {fieldError("nextStepText")}
    </>
  );
}
