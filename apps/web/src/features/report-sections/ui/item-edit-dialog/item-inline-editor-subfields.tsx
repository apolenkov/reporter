"use client";

import { type JSX, type RefObject, useContext, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import {
  ItemDescriptionField,
  ItemNextStepField,
  ItemStatusFields,
} from "../item-card-status-icons/item-edit-dialog-fields";
import { choicesForWeek } from "../item-status/item-status-choices";
import { NextStepTaken } from "../overview-record-context/overview-record-context";
import { StageSelectionLabel, StageToggles } from "../overview-record-context/overview-stages";
import { ParentPicker } from "../overview-week-grid/parent-picker";
import { StageStep } from "../overview-week-grid/stage-step/stage-step";
import type { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import type { ItemEditDialogProps } from "./item-edit-dialog";

type InlineForm = Omit<
  ReturnType<typeof useItemEditDialog>,
  | "dialogSurfaceRef"
  | "handleKeyDown"
  | "handleSave"
  | "handleSaveAndAddAnother"
  | "requestClose"
  | "discardDialog"
  | "unloadGuardDialog"
>;

export function InlineStageStep({ form }: { readonly form: InlineForm }): JSX.Element {
  const t = useTranslations("leadOverview");
  const deadEndNotice = t("ii.da", { name: form.parentName });
  if (form.availableStages.length > 1)
    return <InlineStageChoice form={form} deadEndNotice={deadEndNotice} />;
  return (
    <StageStep
      id="item-stage"
      stageNames={form.stageNames}
      availableStages={form.availableStages}
      isDeadEnd={form.isDeadEnd}
      error={form.stageError}
      deadEndNotice={deadEndNotice}
      onChange={(next) => {
        form.onStageChange([...next]);
      }}
    />
  );
}

function InlineStageChoice({
  form,
  deadEndNotice,
}: {
  readonly form: InlineForm;
  readonly deadEndNotice: string;
}) {
  return (
    <fieldset name="stageNames" className="min-w-0" aria-invalid={!!form.stageError}>
      <StageSelectionLabel selected={form.stageNames} />
      {form.isDeadEnd && <p>{deadEndNotice}</p>}
      <StageToggles
        owned={form.availableStages}
        selected={form.stageNames}
        onChange={form.onStageChange}
      />
      {form.stageError && (
        <p role="alert" className="text-compact text-destructive">
          {form.stageError}
        </p>
      )}
    </fieldset>
  );
}

// Once an error has revealed the next-step field, it stays on screen.
function useRevealedByError(hasError: boolean): boolean {
  const [revealed, setRevealed] = useState(false);
  if (hasError && !revealed) setRevealed(true);
  return hasError || revealed;
}

interface PrimaryFieldsProps {
  readonly form: InlineForm;
  readonly week: "current" | "next";
  readonly showNextStep: boolean;
  readonly showStatus: boolean;
  readonly nextStepTextareaRef: RefObject<HTMLTextAreaElement | null>;
}

export function NextStepSlot({
  form,
  week,
  showNextStep,
  nextStepTextareaRef,
}: PrimaryFieldsProps): JSX.Element | null {
  const revealed = useRevealedByError(Boolean(form.nextStepTextError));
  const taken = useContext(NextStepTaken);
  const t = useTranslations("leadOverview");
  if (week !== "current") return null;
  if (taken) return <p className="text-compact text-muted-foreground">{t("rec.nw")}</p>;
  if (!showNextStep && !revealed) return null;
  return <ItemNextStepField {...form} nextStepTextareaRef={nextStepTextareaRef} />;
}

function InlineStatusFields(props: PrimaryFieldsProps) {
  const { form, week } = props;
  const locale = useAppLocale();
  return (
    <div className="lead-item-followup grid min-w-0 gap-4 md:grid-cols-2">
      <ItemStatusFields {...form} choices={choicesForWeek(week, locale)} />
      <NextStepSlot {...props} />
    </div>
  );
}

export function InlineEditPrimaryFields(props: PrimaryFieldsProps): JSX.Element {
  const { form, week, showStatus } = props;
  return (
    <>
      <div className="min-w-0">
        <ItemDescriptionField {...form} week={week} />
      </div>
      {form.requiresStages && (
        <div className="grid min-w-0 content-start gap-2">
          <InlineStageStep form={form} />
        </div>
      )}
      {showStatus && <InlineStatusFields {...props} />}
    </>
  );
}

interface InlineEditDetailsProps {
  readonly form: InlineForm;
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
}

export function InlineEditDetails(props: InlineEditDetailsProps): JSX.Element {
  const { form, products, activities } = props;
  return (
    <div className="min-w-0 [&_select]:min-h-11 [&_[data-slot=field]]:gap-2">
      <ParentPicker
        id="item-product"
        value={form.parent}
        error={form.parentError}
        products={products}
        activities={activities}
        onChange={form.onParentChange}
      />
    </div>
  );
}
