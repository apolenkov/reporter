"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import type { CreatePeriodValues } from "./periods-tab-dialog";
import { CreatePeriodDialog } from "./periods-tab-dialog";

interface PeriodsTabDialogsProps {
  readonly showCreate: boolean;
  readonly onCancelCreate: () => void;
  readonly onSubmitCreate: (values: CreatePeriodValues) => void;
  readonly createIsPending: boolean;
  readonly editingRow: PeriodListItem | null;
  readonly onCancelEdit: () => void;
  readonly onSubmitEdit: (values: CreatePeriodValues) => void;
  readonly editIsPending: boolean;
  readonly publishConfirm: PeriodListItem | null;
  readonly publishIsPending: boolean;
  readonly onClosePublish: () => void;
  readonly onConfirmPublish: () => void;
  readonly reopenConfirm: PeriodListItem | null;
  readonly reopenIsPending: boolean;
  readonly onCloseReopen: () => void;
  readonly onConfirmReopen: () => void;
  readonly deleteConfirm: PeriodListItem | null;
  readonly deleteIsPending: boolean;
  readonly onCloseDelete: () => void;
  readonly onConfirmDelete: () => void;
}

type PeriodConfirmDialogsProps = Pick<
  PeriodsTabDialogsProps,
  | "publishConfirm"
  | "publishIsPending"
  | "onClosePublish"
  | "onConfirmPublish"
  | "reopenConfirm"
  | "reopenIsPending"
  | "onCloseReopen"
  | "onConfirmReopen"
  | "deleteConfirm"
  | "deleteIsPending"
  | "onCloseDelete"
  | "onConfirmDelete"
>;

function PeriodConfirmDialogs({
  publishConfirm,
  publishIsPending,
  onClosePublish,
  onConfirmPublish,
  reopenConfirm,
  reopenIsPending,
  onCloseReopen,
  onConfirmReopen,
  deleteConfirm,
  deleteIsPending,
  onCloseDelete,
  onConfirmDelete,
}: PeriodConfirmDialogsProps) {
  const t = useTranslations("adminPeriod");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  return (
    <>
      {publishConfirm && (
        <ConfirmationDialog
          open={true}
          title={t("confirm.publishTitle")}
          description={t("confirm.publishDescription", {
            label: publishConfirm.weekLabel ?? formatWeekLabel(publishConfirm.periodStart, locale),
            range: formatPeriodRangeWithYear(
              publishConfirm.periodStart,
              publishConfirm.periodEnd,
              locale,
            ),
          })}
          confirmLabel={publishIsPending ? t("confirm.publishPending") : t("confirm.publishLabel")}
          testId="periods-publish-dialog"
          isPending={publishIsPending}
          onClose={onClosePublish}
          onConfirm={onConfirmPublish}
        />
      )}

      {reopenConfirm && (
        <ConfirmationDialog
          open={true}
          title={t("confirm.reopenTitle")}
          description={t("confirm.reopenDescription")}
          confirmLabel={reopenIsPending ? t("confirm.reopenPending") : t("confirm.reopenLabel")}
          testId="periods-reopen-dialog"
          isPending={reopenIsPending}
          onClose={onCloseReopen}
          onConfirm={onConfirmReopen}
        />
      )}

      {deleteConfirm && (
        <ConfirmationDialog
          open={true}
          title={t("confirm.deleteTitle")}
          description={t("confirm.deleteDescription", {
            label: deleteConfirm.weekLabel ?? formatWeekLabel(deleteConfirm.periodStart, locale),
            range: formatPeriodRangeWithYear(
              deleteConfirm.periodStart,
              deleteConfirm.periodEnd,
              locale,
            ),
          })}
          confirmLabel={deleteIsPending ? t("confirm.deletePending") : tCommon("actions.delete")}
          variant="destructive"
          testId="periods-delete-dialog"
          isPending={deleteIsPending}
          onClose={onCloseDelete}
          onConfirm={onConfirmDelete}
        />
      )}
    </>
  );
}

export function PeriodsTabDialogs({
  showCreate,
  onCancelCreate,
  onSubmitCreate,
  createIsPending,
  editingRow,
  onCancelEdit,
  onSubmitEdit,
  editIsPending,
  publishConfirm,
  publishIsPending,
  onClosePublish,
  onConfirmPublish,
  reopenConfirm,
  reopenIsPending,
  onCloseReopen,
  onConfirmReopen,
  deleteConfirm,
  deleteIsPending,
  onCloseDelete,
  onConfirmDelete,
}: PeriodsTabDialogsProps): JSX.Element {
  return (
    <>
      {showCreate && (
        <CreatePeriodDialog
          mode="create"
          onCancel={onCancelCreate}
          onSubmit={onSubmitCreate}
          isPending={createIsPending}
        />
      )}

      {editingRow && (
        <CreatePeriodDialog
          mode="edit"
          initialValues={editingRow}
          onCancel={onCancelEdit}
          onSubmit={onSubmitEdit}
          isPending={editIsPending}
        />
      )}

      <PeriodConfirmDialogs
        publishConfirm={publishConfirm}
        publishIsPending={publishIsPending}
        onClosePublish={onClosePublish}
        onConfirmPublish={onConfirmPublish}
        reopenConfirm={reopenConfirm}
        reopenIsPending={reopenIsPending}
        onCloseReopen={onCloseReopen}
        onConfirmReopen={onConfirmReopen}
        deleteConfirm={deleteConfirm}
        deleteIsPending={deleteIsPending}
        onCloseDelete={onCloseDelete}
        onConfirmDelete={onConfirmDelete}
      />
    </>
  );
}
