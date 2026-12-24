"use client";

import {
  fromOrganizationWallClock,
  type PeriodListItem,
  toOrganizationWallClock,
} from "@weeklyreport/shared";
import { type JSX, type ReactNode, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { toIsoDateString } from "../../../../shared/lib/format/format-date";
import { FormDialog } from "../../../../shared/ui/dialogs/form-dialog";
import { useFormDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import { PeriodDialogActions } from "./periods-tab-dialog-chrome";
import { CreatePeriodFields } from "./periods-tab-dialog-fields";
import { computeDeadlineError, nextMonday } from "./periods-tab-dialog-helpers";

// `deadline` and `weekLabel` are nullable so edit-mode can clear an existing
// value with an explicit `null` — a period without a deadline is legal and
// deadline-driven automation skips it. Create-mode omits them instead.
interface CreatePeriodValues {
  periodStart: Date;
  periodEnd?: Date | undefined;
  deadline?: Date | null | undefined;
  weekLabel?: string | null | undefined;
}

function getDialogCopy(
  isEdit: boolean,
  t: AppTranslator<"adminPeriod">,
  tCommon: AppTranslator<"common">,
) {
  if (isEdit) {
    return {
      title: t("dialog.editTitle"),
      description: t("dialog.editDescription"),
      submit: { idle: tCommon("actions.save"), pending: t("dialog.editPending") },
    };
  }
  return {
    title: t("tab.newPeriod"),
    description: t("dialog.createDescription"),
    submit: { idle: t("tab.newPeriod"), pending: t("dialog.createPending") },
  };
}

interface PeriodFieldValues {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly deadline: string;
  readonly weekLabel: string;
}

interface PeriodFieldSetters {
  readonly setPeriodStart: (next: string) => void;
  readonly setPeriodEnd: (next: string) => void;
  readonly setDeadline: (next: string) => void;
  readonly setWeekLabel: (next: string) => void;
}

// Initialise from the edited row when there is one, from the scheduler default
// otherwise. The lazy-init form (`useState(() => …)`) keeps both branches cheap.
function usePeriodDialogForm(editedPeriod: PeriodListItem | undefined, timeZone: string) {
  const [periodStart, setPeriodStart] = useState(() =>
    editedPeriod ? toIsoDateString(editedPeriod.periodStart) : nextMonday(new Date(), timeZone),
  );
  const [periodEnd, setPeriodEnd] = useState(() =>
    editedPeriod ? toIsoDateString(editedPeriod.periodEnd) : "",
  );
  const [deadline, setDeadline] = useState(() =>
    editedPeriod && editedPeriod.deadline !== null
      ? toOrganizationWallClock(editedPeriod.deadline, timeZone)
      : "",
  );
  const [weekLabel, setWeekLabel] = useState(editedPeriod?.weekLabel ?? "");

  return {
    values: { periodStart, periodEnd, deadline, weekLabel },
    setters: { setPeriodStart, setPeriodEnd, setDeadline, setWeekLabel },
  };
}

// Empty means "clear this value" while editing and "let the server derive the
// default" while creating.
function resolveDeadlineForSubmit(
  deadline: string,
  timeZone: string,
  isEdit: boolean,
): Date | null | undefined {
  if (deadline !== "") return fromOrganizationWallClock(deadline, timeZone);
  return isEdit ? null : undefined;
}

function resolveWeekLabelForSubmit(weekLabel: string, isEdit: boolean): string | null | undefined {
  const trimmed = weekLabel.trim();
  if (trimmed !== "") return trimmed;
  return isEdit ? null : undefined;
}

function buildCreatePeriodValues(
  values: PeriodFieldValues,
  timeZone: string,
  isEdit: boolean,
): CreatePeriodValues {
  return {
    periodStart: new Date(`${values.periodStart}T00:00:00.000Z`),
    periodEnd: values.periodEnd ? new Date(`${values.periodEnd}T23:59:59.999Z`) : undefined,
    deadline: resolveDeadlineForSubmit(values.deadline, timeZone, isEdit),
    weekLabel: resolveWeekLabelForSubmit(values.weekLabel, isEdit),
  };
}

function buildPeriodSubmitValues({
  values,
  editedPeriod,
  envelopeFrozen,
  timeZone,
  isEdit,
}: {
  readonly values: PeriodFieldValues;
  readonly editedPeriod: PeriodListItem | undefined;
  readonly envelopeFrozen: boolean;
  readonly timeZone: string;
  readonly isEdit: boolean;
}): CreatePeriodValues {
  if (envelopeFrozen && editedPeriod) {
    return {
      periodStart: editedPeriod.periodStart,
      periodEnd: editedPeriod.periodEnd,
      deadline: editedPeriod.deadline,
      weekLabel: resolveWeekLabelForSubmit(values.weekLabel, true),
    };
  }
  return buildCreatePeriodValues(values, timeZone, isEdit);
}

function isEndBeforeStart(periodStart: string, periodEnd: string) {
  return new Date(`${periodEnd}T23:59:59.999Z`) < new Date(`${periodStart}T00:00:00.000Z`);
}

function isInvalidEnd(periodEnd: string) {
  return periodEnd !== "" && Number.isNaN(new Date(`${periodEnd}T23:59:59.999Z`).getTime());
}

function computePeriodEndError(
  { periodStart, periodEnd }: Pick<PeriodFieldValues, "periodStart" | "periodEnd">,
  isEdit: boolean,
  t: AppTranslator<"adminPeriod">,
) {
  if (isEdit && periodEnd === "") return t("dialog.periodEndRequired");
  if (isInvalidEnd(periodEnd)) {
    return t("dialog.periodEndInvalid");
  }
  if (periodStart && periodEnd && isEndBeforeStart(periodStart, periodEnd)) {
    return t("dialog.periodEndBeforeStart");
  }
  return null;
}

interface PeriodDialogFormState {
  readonly values: PeriodFieldValues;
  readonly setters: PeriodFieldSetters;
}

interface PeriodDialogValidation {
  readonly periodStartError: string | null;
  readonly deadlineError: string | null;
  readonly deadlineClearHint: string | null;
  readonly periodEndError: string | null;
  readonly canSubmit: boolean;
}

interface PeriodDialogContext {
  readonly isEdit: boolean;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"adminPeriod">;
}

function periodStartValidation(periodStart: string, t: AppTranslator<"adminPeriod">) {
  if (periodStart === "") return null;
  if (!Number.isNaN(new Date(`${periodStart}T00:00:00.000Z`).getTime())) return null;
  return t("dialog.periodStartInvalid");
}

// An empty deadline in edit-mode is a legal explicit clear, so it earns a
// consequence hint rather than an error. An end date cannot be cleared — a
// period must end — so emptying it in edit-mode is a loud error.
function derivePeriodDialogValidation(
  props: CreatePeriodDialogProps,
  form: PeriodDialogFormState,
  context: PeriodDialogContext,
) {
  const { values } = form;
  const { isEdit, locale, t } = context;
  const periodStartError = periodStartValidation(values.periodStart, t);
  const deadlineError = computeDeadlineError({
    deadline: values.deadline,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    timeZone: props.timeZone,
    locale,
  });
  const periodEndError = computePeriodEndError(values, isEdit, t);
  return {
    periodStartError,
    deadlineError,
    deadlineClearHint: isEdit && values.deadline === "" ? t("dialog.deadlineClearedHint") : null,
    periodEndError,
    canSubmit:
      values.periodStart !== "" &&
      !props.isPending &&
      !periodStartError &&
      !deadlineError &&
      !periodEndError,
  };
}

interface CreatePeriodDialogProps {
  // `create` opens as «Add period» with a scheduler-aligned default; `edit`
  // opens as «Edit period» prefilled from `initialValues` (the row being edited).
  readonly mode: "create" | "edit";
  readonly initialValues?: PeriodListItem;
  /** The deadline is entered on the organization's clock. */
  readonly timeZone: string;
  readonly onCancel: () => void;
  readonly onSubmit: (values: CreatePeriodValues) => void;
  readonly isPending: boolean;
}

interface PeriodDialogSetup {
  readonly copy: ReturnType<typeof getDialogCopy>;
  readonly form: PeriodDialogFormState;
  readonly validation: PeriodDialogValidation;
  readonly edited: PeriodListItem | undefined;
  readonly isEdit: boolean;
  readonly envelopeFrozen: boolean;
  readonly requestClose: () => void;
  readonly discardDialog: ReactNode;
}

interface PeriodDialogModel {
  readonly setup: PeriodDialogSetup;
  readonly isPending: boolean;
  readonly timeZone: string;
  readonly submit: () => void;
}

interface PeriodDialogPartProps {
  readonly dialog: PeriodDialogModel;
}

function usePeriodDialogSetup(props: CreatePeriodDialogProps) {
  const t = useTranslations("adminPeriod");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  const edited = props.mode === "edit" ? props.initialValues : undefined;
  const isEdit = edited !== undefined;
  const envelopeFrozen = edited?.periodState === "published" || edited?.periodState === "archived";
  const form = usePeriodDialogForm(edited, props.timeZone);
  const { requestClose, discardDialog } = useFormDiscardGuard({
    form: form.values,
    isSaving: props.isPending,
    onClose: props.onCancel,
  });
  const validation = derivePeriodDialogValidation(props, form, { isEdit, locale, t });
  const copy = getDialogCopy(isEdit, t, tCommon);
  return { copy, form, validation, edited, isEdit, envelopeFrozen, requestClose, discardDialog };
}

function useCreatePeriodDialog(props: CreatePeriodDialogProps) {
  const setup = usePeriodDialogSetup(props);
  const submit = () => {
    if (!setup.validation.canSubmit) return;
    props.onSubmit(
      buildPeriodSubmitValues({
        values: setup.form.values,
        editedPeriod: setup.edited,
        envelopeFrozen: setup.envelopeFrozen,
        timeZone: props.timeZone,
        isEdit: setup.isEdit,
      }),
    );
  };
  return { setup, isPending: props.isPending, timeZone: props.timeZone, submit };
}

function CreatePeriodDialogModal({ dialog }: PeriodDialogPartProps) {
  return (
    <FormDialog
      title={dialog.setup.copy.title}
      description={dialog.setup.copy.description}
      size="sm"
      pending={dialog.isPending}
      overlayTestId="periods-create-dialog"
      onRequestClose={dialog.setup.requestClose}
      footer={
        <PeriodDialogActions
          onCancel={dialog.setup.requestClose}
          onSubmit={dialog.submit}
          isPending={dialog.isPending}
          canSubmit={dialog.setup.validation.canSubmit}
          submitLabel={dialog.setup.copy.submit[dialog.isPending ? "pending" : "idle"]}
        />
      }
    >
      <CreatePeriodDialogFields dialog={dialog} />
    </FormDialog>
  );
}

function CreatePeriodDialogFields({ dialog }: PeriodDialogPartProps) {
  return (
    <CreatePeriodFields
      envelopeFrozen={dialog.setup.envelopeFrozen}
      periodStart={dialog.setup.form.values.periodStart}
      periodStartError={dialog.setup.validation.periodStartError}
      onPeriodStartChange={dialog.setup.form.setters.setPeriodStart}
      periodEnd={dialog.setup.form.values.periodEnd}
      onPeriodEndChange={dialog.setup.form.setters.setPeriodEnd}
      isEdit={dialog.setup.isEdit}
      periodEndError={dialog.setup.validation.periodEndError}
      deadline={dialog.setup.form.values.deadline}
      onDeadlineChange={dialog.setup.form.setters.setDeadline}
      deadlineError={dialog.setup.validation.deadlineError}
      deadlineClearHint={dialog.setup.validation.deadlineClearHint}
      timeZone={dialog.timeZone}
      weekLabel={dialog.setup.form.values.weekLabel}
      onWeekLabelChange={dialog.setup.form.setters.setWeekLabel}
    />
  );
}

export function CreatePeriodDialog(props: CreatePeriodDialogProps): JSX.Element {
  const dialog = useCreatePeriodDialog(props);
  return (
    <>
      <CreatePeriodDialogModal dialog={dialog} />
      {dialog.setup.discardDialog}
    </>
  );
}
