"use client";

import { type JSX, type RefObject, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useFormKeys } from "../../../../shared/lib/keyboard/form-keys";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import {
  ItemDescriptionField,
  ItemNextStepField,
  ItemPriorityRankField,
  ItemStatusFields,
} from "../item-card-status-icons/item-edit-dialog-fields";
import { choicesForWeek } from "../item-status/item-status-choices";
import { StageToggles } from "../overview-record-context/overview-stages";
import { ParentPicker } from "../overview-week-grid/parent-picker";
import { StageStep } from "../overview-week-grid/stage-step/stage-step";
import type { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import type { ItemEditDialogProps } from "./item-edit-dialog";

export type InlineForm = Omit<
  ReturnType<typeof useItemEditDialog>,
  | "dialogSurfaceRef"
  | "handleKeyDown"
  | "handleSave"
  | "handleSaveAndAddAnother"
  | "requestClose"
  | "discardDialog"
  | "unloadGuardDialog"
>;

function InlineStageStep({ form }: { readonly form: InlineForm }) {
  const t = useTranslations("leadOverview");
  if (form.availableStages.length <= 1)
    return (
      <StageStep
        id="item-stage"
        stageNames={form.stageNames}
        availableStages={form.availableStages}
        isDeadEnd={form.isDeadEnd}
        error={form.stageError}
        deadEndNotice={t("ii.da", { name: form.parentName })}
        onChange={(next) => {
          form.onStageChange([...next]);
        }}
      />
    );
  return (
    <fieldset name="stageNames" className="min-w-0" aria-invalid={!!form.stageError}>
      <legend>{t("sh.st")}</legend>
      {form.isDeadEnd && <p>{t("ii.da", { name: form.parentName })}</p>}
      <StageToggles
        owned={form.availableStages}
        selected={form.stageNames}
        onChange={form.onStageChange}
      />
      {form.stageError && <p role="alert">{form.stageError}</p>}
    </fieldset>
  );
}

// Once an error has revealed the next-step field, it stays on screen.
function useRevealedByError(hasError: boolean): boolean {
  const [revealed, setRevealed] = useState(false);
  if (hasError && !revealed) setRevealed(true);
  return hasError || revealed;
}

function InlineStatusFields({
  form,
  week,
}: {
  readonly form: InlineForm;
  readonly week: "current" | "next";
}) {
  const locale = useAppLocale();
  return (
    <div>
      <ItemStatusFields {...form} choices={choicesForWeek(week, locale)} />
    </div>
  );
}

export function InlineEditPrimaryFields({
  form,
  week,
  showNextStep,
  showStatus,
  nextStepTextareaRef,
}: {
  readonly form: InlineForm;
  readonly week: "current" | "next";
  readonly showNextStep: boolean;
  readonly showStatus: boolean;
  readonly nextStepTextareaRef: RefObject<HTMLTextAreaElement | null>;
}): JSX.Element {
  const nextStepRevealed = useRevealedByError(Boolean(form.nextStepTextError));
  return (
    <>
      <ItemDescriptionField {...form} week={week} />
      {(showNextStep || nextStepRevealed) && week === "current" ? (
        <div className="space-y-2">
          <ItemNextStepField {...form} nextStepTextareaRef={nextStepTextareaRef} />
        </div>
      ) : null}
      {!form.isActivityParent ? <InlineStageStep form={form} /> : null}
      {showStatus && <InlineStatusFields form={form} week={week} />}
    </>
  );
}

function DetailsSummary() {
  const t = useTranslations("leadOverview");
  const onKeyDown = useFormKeys();
  return (
    <summary
      onKeyDown={onKeyDown}
      className="min-h-[var(--touch-target-min)] cursor-pointer py-3 text-compact font-semibold text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      {t("ii.ed")}
    </summary>
  );
}

interface InlineEditDetailsProps {
  readonly form: InlineForm;
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
  readonly expanded?: boolean;
  readonly showPriority: boolean;
  readonly disabled: boolean;
}

export function InlineEditDetails(props: InlineEditDetailsProps): JSX.Element {
  const { form, products, activities, showPriority, expanded, disabled } = props;
  const fields = (
    <div className="space-y-3 pt-2">
      <ParentPicker
        id="item-product"
        value={form.parent}
        products={products}
        activities={activities}
        onChange={form.onParentChange}
      />
      {showPriority ? <ItemPriorityRankField {...form} /> : null}
    </div>
  );
  return (
    <fieldset disabled={disabled} className="min-w-0 border-0 p-0">
      {expanded ? (
        fields
      ) : (
        <details>
          <DetailsSummary />
          {fields}
        </details>
      )}
    </fieldset>
  );
}
