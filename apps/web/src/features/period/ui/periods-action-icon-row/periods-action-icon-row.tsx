"use client";

import type { PeriodListItem } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import {
  type RowActionItem,
  RowActions,
  type RowPrimaryAction,
} from "../../../../shared/ui/row-actions/row-actions";

export interface PeriodActionHandlers {
  readonly onPublish: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly onReopen: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly onArchive: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly onUnarchive: (row: PeriodListItem) => void;
  readonly onDelete: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
  readonly onEdit: (row: PeriodListItem, trigger?: HTMLElement | null) => void;
}

function periodRange(row: PeriodListItem, locale: AppLocale): string {
  return formatPeriodRangeWithYear(row.periodStart, row.periodEnd, locale);
}

// Names the period so identical actions stay distinct across rows.
function actionLabel(
  label: string,
  row: PeriodListItem,
  locale: AppLocale,
  t: AppTranslator<"adminPeriod">,
): string {
  return t("actions.itemAria", { label, range: periodRange(row, locale) });
}

interface PrimaryActionArgs {
  readonly row: PeriodListItem;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"adminPeriod">;
  readonly restoreLabel: string;
  readonly handlers: Pick<PeriodActionHandlers, "onPublish" | "onReopen" | "onUnarchive">;
}

function primaryActionFor({
  row,
  locale,
  t,
  restoreLabel,
  handlers,
}: PrimaryActionArgs): RowPrimaryAction | undefined {
  if (row.periodState === "open") {
    return {
      label: t("actions.publishButton"),
      ariaLabel: actionLabel(t("actions.publishNow"), row, locale, t),
      testId: `action-publish-${row.id}`,
      onClick: () => handlers.onPublish(row),
    };
  }
  if (row.periodState === "published" && row.canReopen) {
    return {
      label: t("actions.reopenButton"),
      ariaLabel: actionLabel(t("actions.reopenButton"), row, locale, t),
      testId: `action-reopen-${row.id}`,
      onClick: () => handlers.onReopen(row),
    };
  }
  if (row.periodState === "archived") {
    return {
      label: restoreLabel,
      ariaLabel: actionLabel(t("actions.unarchivePeriod"), row, locale, t),
      variant: "outline",
      testId: `action-unarchive-${row.id}`,
      onClick: () => handlers.onUnarchive(row),
    };
  }
  return undefined;
}

function canDeletePeriod(row: PeriodListItem): boolean {
  return (
    row.periodState !== "published" &&
    row.periodState !== "archived" &&
    row.periodStatus !== "reopened"
  );
}

function menuItemsFor(
  row: PeriodListItem,
  archiveLabel: string,
  deleteLabel: string,
  handlers: Pick<PeriodActionHandlers, "onArchive" | "onDelete">,
): readonly RowActionItem[] {
  return [
    ...(row.canArchive
      ? [
          {
            key: "archive",
            label: archiveLabel,
            testId: `action-archive-${row.id}`,
            onSelect: (trigger: HTMLButtonElement) => handlers.onArchive(row, trigger),
          },
        ]
      : []),
    ...(canDeletePeriod(row)
      ? [
          {
            key: "delete",
            label: deleteLabel,
            destructive: true,
            testId: `action-delete-${row.id}`,
            onSelect: (trigger: HTMLButtonElement) => handlers.onDelete(row, trigger),
          },
        ]
      : []),
  ];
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
  const common = useTranslations("common");
  const locale = useAppLocale();
  const range = periodRange(row, locale);

  return (
    <div
      role="group"
      aria-label={t("actions.groupAria", { range })}
      data-testid={`action-icons-${row.id}`}
    >
      <RowActions
        name={range}
        menuTestId={`action-menu-trigger-${row.id}`}
        edit={{
          ariaLabel: actionLabel(t("actions.editPeriod"), row, locale, t),
          onClick: () => onEdit(row),
          testId: `action-edit-${row.id}`,
        }}
        primaryAction={primaryActionFor({
          row,
          locale,
          t,
          restoreLabel: common("actions.restoreFromArchive"),
          handlers: { onPublish, onReopen, onUnarchive },
        })}
        items={menuItemsFor(row, common("actions.archive"), common("actions.delete"), {
          onArchive,
          onDelete,
        })}
      />
    </div>
  );
}
