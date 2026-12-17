import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import {
  ArchiveIcon,
  DeleteIcon,
  EditIcon,
  IconButton,
  PublishIcon,
  ReopenIcon,
  UnarchiveIcon,
} from "./periods-tab-icons";

export interface PeriodActionHandlers {
  readonly onPublish: (row: PeriodListItem) => void;
  readonly onReopen: (row: PeriodListItem) => void;
  readonly onArchive: (row: PeriodListItem) => void;
  readonly onUnarchive: (row: PeriodListItem) => void;
  readonly onDelete: (row: PeriodListItem) => void;
  readonly onEdit: (row: PeriodListItem) => void;
}

function periodRange(row: PeriodListItem, locale: AppLocale): string {
  return formatPeriodRangeWithYear(row.periodStart, row.periodEnd, locale);
}

// Names the period so identical icon buttons stay distinct across rows.
function actionLabel(
  label: string,
  row: PeriodListItem,
  locale: AppLocale,
  t: AppTranslator<"adminPeriod">,
): string {
  return t("actions.itemAria", { label, range: periodRange(row, locale) });
}

// Publish/reopen/archive/unarchive — the lifecycle transitions, each shown
// only in the state that admits it.
function PeriodStateActions({
  row,
  onPublish,
  onReopen,
  onArchive,
  onUnarchive,
}: {
  readonly row: PeriodListItem;
} & Pick<PeriodActionHandlers, "onPublish" | "onReopen" | "onArchive" | "onUnarchive">) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  return (
    <>
      {row.periodState === "open" && (
        <IconButton
          testId={`action-publish-${row.id}`}
          label={actionLabel(t("actions.publishNow"), row, locale, t)}
          onClick={() => onPublish(row)}
          icon={<PublishIcon />}
        />
      )}
      {row.periodState === "published" && row.canReopen && (
        <IconButton
          testId={`action-reopen-${row.id}`}
          label={actionLabel(t("actions.reopenPeriod"), row, locale, t)}
          onClick={() => onReopen(row)}
          icon={<ReopenIcon />}
        />
      )}
      {row.canArchive && (
        <IconButton
          testId={`action-archive-${row.id}`}
          label={actionLabel(t("actions.archivePeriod"), row, locale, t)}
          onClick={() => onArchive(row)}
          tone="danger"
          icon={<ArchiveIcon />}
        />
      )}
      {row.periodState === "archived" && (
        <IconButton
          testId={`action-unarchive-${row.id}`}
          label={actionLabel(t("actions.unarchivePeriod"), row, locale, t)}
          onClick={() => onUnarchive(row)}
          icon={<UnarchiveIcon />}
        />
      )}
    </>
  );
}

function DeleteAction({
  row,
  onDelete,
}: {
  readonly row: PeriodListItem;
} & Pick<PeriodActionHandlers, "onDelete">) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  // Mirrors the delete service: only an open, unarchived draft period can
  // be deleted — published, reopened, and every archived row stay disabled.
  const deleteDisabled =
    row.periodState === "published" ||
    row.periodState === "archived" ||
    row.periodStatus === "reopened";

  if (deleteDisabled) {
    return (
      <IconButton
        testId={`action-delete-${row.id}`}
        label={actionLabel(t("actions.cannotDelete"), row, locale, t)}
        onClick={() => {
          /* disabled buttons suppress clicks */
        }}
        icon={<DeleteIcon />}
        tone="danger"
        disabled={true}
      />
    );
  }
  return (
    <IconButton
      testId={`action-delete-${row.id}`}
      label={actionLabel(t("actions.deletePeriod"), row, locale, t)}
      onClick={() => onDelete(row)}
      icon={<DeleteIcon />}
      tone="danger"
    />
  );
}

export function ActionIconRow({
  row,
  onPublish,
  onReopen,
  onArchive,
  onUnarchive,
  onDelete,
  onEdit,
}: {
  readonly row: PeriodListItem;
} & PeriodActionHandlers): JSX.Element {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  return (
    <div
      className="inline-flex items-center gap-1"
      role="group"
      aria-label={t("actions.groupAria", { range: periodRange(row, locale) })}
      data-testid={`action-icons-${row.id}`}
    >
      <IconButton
        testId={`action-edit-${row.id}`}
        label={actionLabel(t("actions.editPeriod"), row, locale, t)}
        onClick={() => onEdit(row)}
        icon={<EditIcon />}
      />
      <PeriodStateActions
        row={row}
        onPublish={onPublish}
        onReopen={onReopen}
        onArchive={onArchive}
        onUnarchive={onUnarchive}
      />
      <DeleteAction row={row} onDelete={onDelete} />
    </div>
  );
}
