"use client";

import {
  fromOrganizationWallClock,
  type PeriodListItem,
  toOrganizationWallClock,
} from "@weeklyreport/shared";
import type { RefObject } from "react";
import { type JSX, useRef, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import { toIsoDateString } from "../../../../shared/lib/format/format-date";
import { useFormDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import { PeriodDialogActions, PeriodDialogSurface } from "./periods-tab-dialog-chrome";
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
    title: t("dialog.createTitle"),
    description: t("dialog.createDescription"),
    submit: { idle: t("dialog.createSubmit"), pending: t("dialog.createPending") },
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
function usePeriodDialogForm(
  editedPeriod: PeriodListItem | undefined,
  timeZone: string,
): {
  readonly values: PeriodFieldValues;
  readonly setters: PeriodFieldSetters;
  readonly surfaceRef: RefObject<HTMLDivElement | null>;
} {
  const [periodStart, setPeriodStart] = useState(() =>
    editedPeriod ? toIsoDateString(editedPeriod.periodStart) : nextMonday(new Date()),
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
  const surfaceRef = useRef<HTMLDivElement>(null);

  return {
    values: { periodStart, periodEnd, deadline, weekLabel },
    setters: { setPeriodStart, setPeriodEnd, setDeadline, setWeekLabel },
    surfaceRef,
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

function computePeriodEndError(
  { periodStart, periodEnd }: Pick<PeriodFieldValues, "periodStart" | "periodEnd">,
  isEdit: boolean,
  t: AppTranslator<"adminPeriod">,
): string | null {
  if (isEdit && periodEnd === "") return t("dialog.periodEndRequired");
  if (periodEnd && Number.isNaN(new Date(`${periodEnd}T23:59:59.999Z`).getTime())) {
    return t("dialog.periodEndInvalid");
  }
  if (
    periodStart &&
    periodEnd &&
    new Date(`${periodEnd}T23:59:59.999Z`) < new Date(`${periodStart}T00:00:00.000Z`)
  ) {
    return t("dialog.periodEndBeforeStart");
  }
  return null;
}

// An empty deadline in edit-mode is a legal explicit clear, so it earns a
// consequence hint rather than an error. An end date cannot be cleared — a
// period must end — so emptying it in edit-mode is a loud error.
function derivePeriodDialogValidation({
  values,
  isEdit,
  isPending,
  timeZone,
  locale,
  t,
}: {
  readonly values: PeriodFieldValues;
  readonly isEdit: boolean;
  readonly isPending: boolean;
  readonly timeZone: string;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"adminPeriod">;
}): {
  readonly periodStartError: string | null;
  readonly deadlineError: string | null;
  readonly deadlineClearHint: string | null;
  readonly periodEndError: string | null;
  readonly canSubmit: boolean;
} {
  const periodStartError =
    values.periodStart !== "" &&
    Number.isNaN(new Date(`${values.periodStart}T00:00:00.000Z`).getTime())
      ? t("dialog.periodStartInvalid")
      : null;
  const deadlineError = computeDeadlineError({
    deadline: values.deadline,
    periodStart: values.periodStart,
    periodEnd: values.periodEnd,
    timeZone,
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
      !isPending &&
      !periodStartError &&
      !deadlineError &&
      !periodEndError,
  };
}

interface CreatePeriodDialogProps {
  // `create` opens as «New period» with a scheduler-aligned default; `edit`
  // opens as «Edit period» prefilled from `initialValues` (the row being edited).
  readonly mode: "create" | "edit";
  readonly initialValues?: PeriodListItem;
  /** The deadline is entered on the organization's clock. */
  readonly timeZone: string;
  readonly onCancel: () => void;
  readonly onSubmit: (values: CreatePeriodValues) => void;
  readonly isPending: boolean;
}

export function CreatePeriodDialog({
  mode,
  initialValues,
  timeZone,
  onCancel,
  onSubmit,
  isPending,
}: CreatePeriodDialogProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  // Edit semantics need the row itself; without it the dialog stays in create mode.
  const editedPeriod = mode === "edit" ? initialValues : undefined;
  const isEdit = editedPeriod !== undefined;
  const envelopeFrozen =
    editedPeriod?.periodState === "published" || editedPeriod?.periodState === "archived";
  // While the mutation is in flight the dialog must stay put: Escape, backdrop
  // click, and the Cancel button are all suppressed so a submit can't be
  // abandoned mid-flight. Once something differs from the opened values, every
  // way out asks before dropping it.
  const { values, setters, surfaceRef } = usePeriodDialogForm(editedPeriod, timeZone);
  const { requestClose, discardDialog } = useFormDiscardGuard({
    form: values,
    isSaving: isPending,
    onClose: onCancel,
  });
  // Focus trap + Escape/backdrop dismissal via the shared primitive. The dialog
  // mounts on open and `autoFocus`es the first field; the primitive captures the
  // opener at render, so it still restores focus to the trigger on close.
  useDialogFocus({ open: true, onClose: requestClose, containerRef: surfaceRef });
  const validation = derivePeriodDialogValidation({
    values,
    isEdit,
    isPending,
    timeZone,
    locale,
    t,
  });
  const copy = getDialogCopy(isEdit, t, tCommon);

  function handleSubmit() {
    if (!validation.canSubmit) return;
    onSubmit(buildPeriodSubmitValues({ values, editedPeriod, envelopeFrozen, timeZone, isEdit }));
  }

  return (
    <>
      <PeriodDialogSurface
        mode={mode}
        title={copy.title}
        description={copy.description}
        onCancel={requestClose}
        surfaceRef={surfaceRef}
      >
        <fieldset disabled={isPending} className="m-0 min-w-0 border-0 p-0">
          <CreatePeriodFields
            envelopeFrozen={envelopeFrozen}
            periodStart={values.periodStart}
            periodStartError={validation.periodStartError}
            onPeriodStartChange={setters.setPeriodStart}
            periodEnd={values.periodEnd}
            onPeriodEndChange={setters.setPeriodEnd}
            isEdit={isEdit}
            periodEndError={validation.periodEndError}
            deadline={values.deadline}
            onDeadlineChange={setters.setDeadline}
            deadlineError={validation.deadlineError}
            deadlineClearHint={validation.deadlineClearHint}
            timeZone={timeZone}
            weekLabel={values.weekLabel}
            onWeekLabelChange={setters.setWeekLabel}
          />
        </fieldset>
        <PeriodDialogActions
          onCancel={requestClose}
          onSubmit={handleSubmit}
          isPending={isPending}
          canSubmit={validation.canSubmit}
          submitLabel={copy.submit[isPending ? "pending" : "idle"]}
        />
      </PeriodDialogSurface>
      {discardDialog}
    </>
  );
}
