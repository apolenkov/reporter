import { Button } from "@weeklyreport/ui/components/ui/button";
import { Checkbox, Select, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { matchesShortcut } from "../../../../shared/lib/keyboard/shortcut-registry";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import {
  fieldHelpers,
  type FieldProps,
  TextFields,
} from "./status-overview-inline-item-text-field";

function statusLabel(
  status: ItemComposerProps["value"]["status"],
  week: ItemComposerProps["target"]["week"],
  t: AppTranslator<"leadOverview">,
  tc: AppTranslator<"common">,
): string {
  switch (status) {
    case "planned":
      return week === "current" ? t("sh.ns2") : tc("progress.planned");
    case "in_progress":
      return tc("progress.inProgress");
    case "paused":
      return tc("progress.paused");
    case "postponed":
      return tc("progress.postponed");
    case "done":
      return tc("progress.done");
  }
}

export function StatusOverviewInlineItemForm(props: ItemComposerProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { target, view, onSubmit, onCancel } = props;
  const id = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const needsDetails = Boolean(
    view.errors.nextStepText ||
    view.errors.status ||
    view.errors.pausedReason ||
    (props.value.status === "paused" && !props.value.pausedReason.trim()),
  );
  const expanded = detailsOpen || needsDetails;
  const error = (field: string) => view.errors[field];
  const disabled = view.pending || !view.canSubmit;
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
      onKeyDown={(event) => {
        if (matchesShortcut(event, "saveAndAdd")) {
          event.preventDefault();
          if (!disabled) onSubmit("save-and-add-another");
        }
      }}
    >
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
      <TextFields {...props} id={id} />
      <StageFields {...props} id={id} />
      <p className="text-sm">
        {t("if.pl", { status: statusLabel(props.value.status, target.week, t, tc) })}
      </p>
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
          <AdvancedFields {...props} id={id} />
          <ProgressFields {...props} id={id} />
        </div>
      )}
      <ParentError message={error("parent")} />
      <Actions disabled={disabled} onCancel={onCancel} onSubmit={onSubmit} />
    </form>
  );
}

function ParentError({ message }: { readonly message: string | undefined }) {
  return message ? (
    <p role="alert" className="text-sm">
      {message}
    </p>
  ) : null;
}

function Actions({
  disabled,
  onCancel,
  onSubmit,
}: {
  readonly disabled: boolean;
  readonly onCancel: ItemComposerProps["onCancel"];
  readonly onSubmit: ItemComposerProps["onSubmit"];
}) {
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

function ProgressFields(props: FieldProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { target, value, view, onChange, id } = props;
  const { error, describedBy, fieldError } = fieldHelpers(view, id);
  return (
    <>
      <label className="block space-y-1 text-sm">
        {t("sh.pg")}
        <Select
          value={value.status}
          aria-invalid={!!error("status")}
          aria-describedby={describedBy("status")}
          onChange={(event) => {
            onChange({
              ...value,
              status: event.target.value as ItemComposerProps["value"]["status"],
            });
          }}
        >
          <option value="planned">{statusLabel("planned", target.week, t, tc)}</option>
          <option value="in_progress">{statusLabel("in_progress", target.week, t, tc)}</option>
          <option value="paused">{statusLabel("paused", target.week, t, tc)}</option>
          <option value="postponed">{statusLabel("postponed", target.week, t, tc)}</option>
          <option value="done">{statusLabel("done", target.week, t, tc)}</option>
        </Select>
      </label>
      {fieldError("status")}
      {value.status === "paused" && (
        <>
          <label className="block space-y-1 text-sm">
            {t("sh.pr2")}
            <Textarea
              name="pausedReason"
              required
              value={value.pausedReason}
              aria-invalid={!!error("pausedReason")}
              aria-describedby={describedBy("pausedReason")}
              onChange={(event) => {
                onChange({ ...value, pausedReason: event.target.value });
              }}
            />
          </label>
          {fieldError("pausedReason")}
        </>
      )}
    </>
  );
}

function StageFields(props: FieldProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const { target, value, view, onChange, id } = props;
  const { describedBy, fieldError } = fieldHelpers(view, id);
  if (target.parent.kind !== "product") return null;
  return (
    <fieldset
      name="stageNames"
      tabIndex={view.eligibleStages.length === 0 ? 0 : undefined}
      aria-describedby={
        [
          view.eligibleStages.length === 0 ? `${id}-no-stages` : undefined,
          describedBy("stageNames"),
        ]
          .filter(Boolean)
          .join(" ") || undefined
      }
      className="min-w-0 space-y-1 text-sm"
    >
      <legend>{t("if.sr")}</legend>
      {view.eligibleStages.length === 0 && <p id={`${id}-no-stages`}>{t("if.ns")}</p>}
      {view.eligibleStages.map((stage) => (
        <label key={stage} className="flex min-h-11 items-center gap-2">
          <Checkbox
            name="stageNames"
            checked={value.stageNames.includes(stage)}
            onChange={(event) => {
              onChange({
                ...value,
                stageNames: event.target.checked
                  ? [...value.stageNames, stage]
                  : value.stageNames.filter((name) => name !== stage),
              });
            }}
          />
          {stageDisplayName(stage, locale)}
        </label>
      ))}
      {value.stageNames
        .filter((stage) => !view.eligibleStages.includes(stage))
        .map((stage) => (
          <div key={stage} className="flex min-h-11 flex-wrap items-center gap-2">
            <span>{t("if.us", { stage: stageDisplayName(stage, locale) })}</span>
            <Button
              type="button"
              variant="outline"
              size="touch"
              aria-label={t("if.ru", { stage: stageDisplayName(stage, locale) })}
              onClick={() => {
                onChange({
                  ...value,
                  stageNames: value.stageNames.filter((name) => name !== stage),
                });
              }}
            >
              {tc("actions.remove")}
            </Button>
          </div>
        ))}
      {fieldError("stageNames")}
    </fieldset>
  );
}
