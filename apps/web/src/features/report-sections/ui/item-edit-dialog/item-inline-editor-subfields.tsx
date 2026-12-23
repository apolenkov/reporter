"use client";

import { type JSX, type RefObject, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import {
  ItemDescriptionField,
  ItemNextStepField,
  ItemPriorityRankField,
  ItemStatusFields,
} from "../item-card-status-icons/item-edit-dialog-fields";
import { choicesForWeek } from "../item-inline-editor/item-status-choices";
import { ParentPicker } from "../overview-week-grid/parent-picker";
import { StageStep } from "../overview-week-grid/stage-step";
import { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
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
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const [nextStepRevealed, setNextStepRevealed] = useState(false);
  const hasNextStepError = Boolean(form.nextStepTextError);
  if (hasNextStepError && !nextStepRevealed) setNextStepRevealed(true);
  return (
    <>
      <ItemDescriptionField {...form} week={week} />
      {(showNextStep || hasNextStepError || nextStepRevealed) && week === "current" ? (
        <div className="space-y-1">
          <ItemNextStepField {...form} nextStepTextareaRef={nextStepTextareaRef} />
        </div>
      ) : null}
      {!form.isActivityParent ? (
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
      ) : null}
      {showStatus && (
        <div>
          <ItemStatusFields {...form} choices={choicesForWeek(week, locale)} />
        </div>
      )}
    </>
  );
}

export function InlineEditDetails({
  form,
  products,
  activities,
  showPriority,
  disabled,
}: {
  readonly form: InlineForm;
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
  readonly showPriority: boolean;
  readonly disabled: boolean;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <fieldset disabled={disabled} className="min-w-0 border-0 p-0">
      <details>
        <summary className="min-h-[var(--touch-target-min)] cursor-pointer py-3 text-compact font-semibold text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
          {t("ii.ed")}
        </summary>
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
      </details>
    </fieldset>
  );
}
