"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import {
  formatPeriodRangeWithYear,
  formatStoredWeekLabel,
  joinPeriodLabel,
} from "../../../../shared/lib/format/format-date";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import type { PeriodMutations } from "../../model/use-lead-form-fill-from/use-period-mutations";
import { ArchivePeriodDialog } from "../dialogs/archive-period-dialog";
import { PeriodPublishDialog } from "../dialogs/period-publish-dialog";
import type { PeriodDialogState } from "../dialogs/use-period-dialog-state";
import { CreatePeriodDialog } from "./periods-tab-dialog";

interface PeriodsTabDialogsProps {
  readonly dialogs: PeriodDialogState;
  readonly mutations: PeriodMutations;
}

interface AllPeriodDialogsProps extends PeriodsTabDialogsProps {
  readonly existing?: readonly PeriodListItem[] | undefined;
  readonly periodLengthDays?: number | undefined;
  readonly timeZone: string;
}

function periodNames(row: PeriodListItem, locale: AppLocale) {
  return {
    label: formatStoredWeekLabel(row.periodStart, row.weekLabel, locale),
    range: formatPeriodRangeWithYear(row.periodStart, row.periodEnd, locale),
  };
}

function PeriodPublishConfirm({ dialogs, mutations }: PeriodsTabDialogsProps) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const row = dialogs.publishConfirm;
  if (!row) return null;
  const { label, range } = periodNames(row, locale);
  return (
    <PeriodPublishDialog
      row={row}
      periodLabel={joinPeriodLabel(label, range, locale)}
      isPending={mutations.publishMut.isPending}
      failure={mutationFailure(mutations.publishMut.error, t("errors.publishFailed"))}
      onCancel={dialogs.closePublish}
      onConfirm={() => {
        mutations.publishMut.mutate({ reportId: row.id });
      }}
    />
  );
}

function PeriodReopenConfirm({ dialogs, mutations }: PeriodsTabDialogsProps) {
  const t = useTranslations("adminPeriod");
  const tPeriod = useTranslations("leadPeriod");
  const tActions = useTranslations("periodActions");
  const row = dialogs.reopenConfirm;
  if (!row) return null;
  return (
    <ConfirmationDialog
      open={true}
      title={t("confirm.reopenTitle")}
      description={t("confirm.reopenDescription")}
      confirmLabel={t("confirm.reopenLabel")}
      pendingLabel={tActions("confirm.reopenPending")}
      testId="periods-reopen-dialog"
      isPending={mutations.reopenMut.isPending}
      failure={mutationFailure(mutations.reopenMut.error, tPeriod("errors.reopenFailedPeriod"))}
      onClose={dialogs.closeReopen}
      onConfirm={() => {
        mutations.reopenMut.mutate({ reportId: row.id });
      }}
    />
  );
}

function PeriodArchiveConfirm({ dialogs, mutations }: PeriodsTabDialogsProps) {
  const t = useTranslations("headReports");
  const locale = useAppLocale();
  const row = dialogs.archiveConfirm;
  if (!row) return null;
  const { label, range } = periodNames(row, locale);
  return (
    <ArchivePeriodDialog
      open
      periodLabel={joinPeriodLabel(label, range, locale)}
      isPending={mutations.archiveMut.isPending}
      failure={mutationFailure(mutations.archiveMut.error, t("shell.archiveFailedToast"))}
      onCancel={dialogs.closeArchive}
      onConfirm={() => {
        mutations.archiveMut.mutate({ periodId: row.id });
      }}
    />
  );
}

function PeriodDeleteConfirm({ dialogs, mutations }: PeriodsTabDialogsProps) {
  const t = useTranslations("adminPeriod");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  const row = dialogs.deleteConfirm;
  if (!row) return null;
  return (
    <ConfirmationDialog
      open={true}
      title={t("confirm.deleteTitle")}
      description={t("confirm.deleteDescription", periodNames(row, locale))}
      confirmLabel={tCommon("actions.delete")}
      pendingLabel={t("confirm.deletePending")}
      variant="destructive"
      testId="periods-delete-dialog"
      isPending={mutations.deleteMut.isPending}
      onClose={dialogs.closeDelete}
      onConfirm={() => {
        mutations.deleteMut.mutate({ reportId: row.id });
      }}
    />
  );
}

function PeriodCreateForm({
  dialogs,
  mutations,
  timeZone,
  existing,
  periodLengthDays,
}: AllPeriodDialogsProps) {
  const { createMut } = mutations;
  if (!dialogs.showCreate) return null;
  return (
    <CreatePeriodDialog
      mode="create"
      existing={existing}
      periodLengthDays={periodLengthDays}
      timeZone={timeZone}
      onCancel={dialogs.closeCreate}
      // Create mode never emits `null` for weekLabel, but TS cannot see that
      // through the dialog's mode discriminator — narrow it back here.
      onSubmit={(values) => {
        createMut.mutate({
          periodStart: values.periodStart,
          periodEnd: values.periodEnd,
          deadline: values.deadline,
          weekLabel: values.weekLabel ?? undefined,
        });
      }}
      isPending={createMut.isPending}
    />
  );
}

function PeriodEditForm({ dialogs, mutations, timeZone }: AllPeriodDialogsProps) {
  const { updateMut } = mutations;
  const { editingRow } = dialogs;
  if (!editingRow) return null;
  return (
    <CreatePeriodDialog
      mode="edit"
      timeZone={timeZone}
      initialValues={editingRow}
      onCancel={dialogs.closeEdit}
      onSubmit={(values) => {
        updateMut.mutate({ reportId: editingRow.id, ...values });
      }}
      isPending={updateMut.isPending}
    />
  );
}

export function PeriodsTabDialogs({
  existing,
  periodLengthDays,
  dialogs,
  mutations,
  timeZone,
}: AllPeriodDialogsProps): JSX.Element {
  return (
    <>
      <PeriodCreateForm
        existing={existing}
        periodLengthDays={periodLengthDays}
        dialogs={dialogs}
        mutations={mutations}
        timeZone={timeZone}
      />
      <PeriodEditForm dialogs={dialogs} mutations={mutations} timeZone={timeZone} />

      <PeriodPublishConfirm dialogs={dialogs} mutations={mutations} />
      <PeriodReopenConfirm dialogs={dialogs} mutations={mutations} />
      <PeriodArchiveConfirm dialogs={dialogs} mutations={mutations} />
      <PeriodDeleteConfirm dialogs={dialogs} mutations={mutations} />
    </>
  );
}
