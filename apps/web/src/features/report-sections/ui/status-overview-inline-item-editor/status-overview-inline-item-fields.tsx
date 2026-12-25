import { Button } from "@weeklyreport/ui/components/ui/button";
import { Checkbox, Select, Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import type { ItemComposerProps } from "../../model/contextual-entry-contract";
import { fieldHelpers, type FieldProps } from "./status-overview-inline-item-text-field";

interface StatusWording {
  readonly t: AppTranslator<"leadOverview">;
  readonly tc: AppTranslator<"common">;
}

export function statusLabel(
  status: ItemComposerProps["value"]["status"],
  week: ItemComposerProps["target"]["week"],
  { t, tc }: StatusWording,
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

function PausedReasonField({ value, view, onChange, id }: FieldProps) {
  const t = useTranslations("leadOverview");
  const { error, describedBy, fieldError } = fieldHelpers(view, id);
  const onKeyDown = useFormKeys();
  return (
    <>
      <label className="block space-y-1 text-sm">
        {t("sh.pr2")}
        <Textarea
          name="pausedReason"
          required
          value={value.pausedReason}
          aria-invalid={!!error("pausedReason")}
          aria-describedby={describedBy("pausedReason")}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            onChange({ ...value, pausedReason: event.target.value });
          }}
        />
      </label>
      {fieldError("pausedReason")}
    </>
  );
}

function StatusOptions({ week }: { readonly week: ItemComposerProps["target"]["week"] }) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const wording = { t, tc };
  return (
    <>
      <option value="planned">{statusLabel("planned", week, wording)}</option>
      <option value="in_progress">{statusLabel("in_progress", week, wording)}</option>
      <option value="paused">{statusLabel("paused", week, wording)}</option>
      <option value="postponed">{statusLabel("postponed", week, wording)}</option>
      <option value="done">{statusLabel("done", week, wording)}</option>
    </>
  );
}

export function ProgressFields(props: FieldProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const { target, value, view, onChange, id } = props;
  const { error, describedBy, fieldError } = fieldHelpers(view, id);
  const onKeyDown = useFormKeys();
  return (
    <>
      <label className="block space-y-1 text-sm">
        {t("sh.pg")}
        <Select
          value={value.status}
          aria-invalid={!!error("status")}
          aria-describedby={describedBy("status")}
          onKeyDown={onKeyDown}
          onChange={(event) => {
            onChange({
              ...value,
              status: event.target.value as ItemComposerProps["value"]["status"],
            });
          }}
        >
          <StatusOptions week={target.week} />
        </Select>
      </label>
      {fieldError("status")}
      {value.status === "paused" && <PausedReasonField {...props} />}
    </>
  );
}

type StageChoiceProps = Pick<ItemComposerProps, "value" | "onChange"> & { readonly stage: string };

function EligibleStage({ stage, value, onChange }: StageChoiceProps) {
  const locale = useAppLocale();
  const onKeyDown = useFormKeys();
  return (
    <label className="flex min-h-11 items-center gap-2">
      <Checkbox
        name="stageNames"
        onKeyDown={onKeyDown}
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
  );
}

function UnavailableStage({ stage, value, onChange }: StageChoiceProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const locale = useAppLocale();
  const onKeyDown = useFormKeys();
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-2">
      <span>{t("if.us", { stage: stageDisplayName(stage, locale) })}</span>
      <Button
        type="button"
        variant="outline"
        size="touch"
        aria-label={t("if.ru", { stage: stageDisplayName(stage, locale) })}
        onKeyDown={onKeyDown}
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
  );
}

function StageSet({ value, view, onChange, id }: FieldProps) {
  const t = useTranslations("leadOverview");
  const { describedBy, fieldError } = fieldHelpers(view, id);
  const none = view.eligibleStages.length === 0;
  const describers = [none ? `${id}-no-stages` : undefined, describedBy("stageNames")];
  return (
    <fieldset
      name="stageNames"
      tabIndex={view.eligibleStages.length === 0 ? 0 : undefined}
      aria-describedby={describers.filter(Boolean).join(" ") || undefined}
      className="min-w-0 space-y-1 text-sm"
    >
      <legend>{t("if.sr")}</legend>
      {none && <p id={`${id}-no-stages`}>{t("if.ns")}</p>}
      {view.eligibleStages.map((stage) => (
        <EligibleStage key={stage} {...{ stage, value, onChange }} />
      ))}
      {value.stageNames
        .filter((stage) => !view.eligibleStages.includes(stage))
        .map((stage) => (
          <UnavailableStage key={stage} {...{ stage, value, onChange }} />
        ))}
      {fieldError("stageNames")}
    </fieldset>
  );
}

export function StageFields(props: FieldProps): JSX.Element | null {
  return props.target.parent.kind === "product" ? <StageSet {...props} /> : null;
}
