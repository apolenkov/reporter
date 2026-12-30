"use client";

import { SAFE_TEXT_MAX_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, RefObject } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ChoiceMenu } from "../../../../shared/ui/forms/choice-menu";
import { RecordTextareaField } from "../../../../shared/ui/forms/record-textarea-field";
import type { ParentActivityOption } from "../../model/lead-submit-readiness/record-parent";
import type { ItemEditDialogProps } from "../item-edit-dialog/item-edit-dialog";
import { PausedReasonField } from "../item-inline-editor/item-paused-reason-field";
import { choicesForWeek } from "../item-status/item-status-choices";
import { StatusSlotView } from "../item-status/item-status-slot";
import type { useItemEditDialog } from "../status-overview/use-item-edit-dialog";
import { PhoneRecordMore } from "./phone-record-more";
import { useWeekSubtitle } from "./phone-week-subtitle";
import { PhoneWindowPage } from "./phone-window";

export type PhoneRecordHandle = Omit<
  ReturnType<typeof useItemEditDialog>,
  "dialogSurfaceRef" | "discardDialog" | "unloadGuardDialog"
>;

export interface PhoneRecordFormProps {
  readonly form: PhoneRecordHandle;
  readonly week: "current" | "next";
  readonly products: ItemEditDialogProps["products"];
  readonly activities: readonly ParentActivityOption[];
  readonly showNextStep: boolean;
  readonly focusNextStep: boolean;
  readonly showStatus: boolean;
  /** The move is confirmed here; the record itself stays as it was. */
  readonly confirmationOnly: boolean;
  readonly saveDisabled: boolean;
  readonly nextStepTextareaRef: RefObject<HTMLTextAreaElement | null>;
}

// The counter appears once the text comes close to the limit.
const COUNTER_FROM = 400;

function DescriptionField({ form, week }: Pick<PhoneRecordFormProps, "form" | "week">) {
  const t = useTranslations("leadOverview");
  return (
    <RecordTextareaField
      id="item-text"
      label={t("sh.d")}
      required
      fill={false}
      value={form.text}
      onChange={form.onTextChange}
      error={form.textError}
      placeholder={week === "current" ? t("fd.pc") : t("fd.pn")}
      minHeightPx={72}
      characterLimit={form.text.length > COUNTER_FROM ? SAFE_TEXT_MAX_LENGTH : undefined}
    />
  );
}

function StatusMenu({ form, week }: Pick<PhoneRecordFormProps, "form" | "week">) {
  const t = useTranslations("leadOverview");
  const options = choicesForWeek(week, useAppLocale()).map(({ value, label, icon: Icon }) => ({
    value,
    label,
    icon: Icon ? <Icon aria-hidden="true" className="size-5" /> : undefined,
  }));
  return (
    <div>
      <p aria-hidden="true" className="mb-2 text-compact font-semibold text-muted-foreground">
        {t("sh.ss")}
      </p>
      <ChoiceMenu
        showIcon
        label={t("sh.ss")}
        placeholder={t("ctl.ns")}
        value={form.status}
        options={options}
        disabled={false}
        onChoose={form.onStatusSelect}
      />
    </div>
  );
}

function StatusFields({ form, week }: Pick<PhoneRecordFormProps, "form" | "week">) {
  return (
    <>
      {form.statusSlot === "locked" ? (
        <StatusSlotView
          slot="locked"
          choices={[]}
          status={form.status}
          onSelect={form.onStatusSelect}
        />
      ) : (
        <StatusMenu form={form} week={week} />
      )}
      {form.status === "paused" ? (
        <PausedReasonField
          value={form.pausedReason}
          error={form.pausedReasonError}
          onChange={form.onPausedReasonChange}
        />
      ) : null}
    </>
  );
}

/** The record in its own window: the text, the status with its reason, the rest under one line. */
export function PhoneRecordForm(props: PhoneRecordFormProps): JSX.Element {
  const { form, week, confirmationOnly } = props;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <PhoneWindowPage
      title={t("ph.record")}
      subtitle={useWeekSubtitle(week)}
      onClose={form.requestClose}
      footer={
        <Button
          type="submit"
          size="touch"
          className="rounded-md"
          disabled={form.isDeadEnd || props.saveDisabled}
        >
          {tc("actions.save")}
        </Button>
      }
    >
      {confirmationOnly ? <p className="text-compact text-muted-foreground">{t("ii.hn")}</p> : null}
      <fieldset disabled={confirmationOnly} className="contents">
        <DescriptionField form={form} week={week} />
        {props.showStatus ? <StatusFields form={form} week={week} /> : null}
      </fieldset>
      <PhoneRecordMore {...props} />
    </PhoneWindowPage>
  );
}
