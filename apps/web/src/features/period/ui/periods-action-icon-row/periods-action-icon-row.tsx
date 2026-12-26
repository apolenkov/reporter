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

interface RowNaming {
  readonly row: PeriodListItem;
  readonly locale: AppLocale;
  readonly t: AppTranslator<"adminPeriod">;
}

// Names the period so identical actions stay distinct across rows.
function actionLabel(label: string, { row, locale, t }: RowNaming): string {
  return t("actions.itemAria", { label, range: periodRange(row, locale) });
}

interface PrimaryActionArgs extends RowNaming {
  readonly restoreLabel: string;
  readonly handlers: Pick<PeriodActionHandlers, "onPublish" | "onReopen" | "onUnarchive">;
}

function publishAction(args: PrimaryActionArgs): RowPrimaryAction {
  const { row, t, handlers } = args;
  return {
    label: t("actions.publishButton"),
    ariaLabel: actionLabel(t("actions.publishNow"), args),
    testId: `action-publish-${row.id}`,
    onClick: () => {
      handlers.onPublish(row);
    },
  };
}

function reopenAction(args: PrimaryActionArgs): RowPrimaryAction {
  const { row, t, handlers } = args;
  return {
    label: t("actions.reopenButton"),
    ariaLabel: actionLabel(t("actions.reopenButton"), args),
    testId: `action-reopen-${row.id}`,
    onClick: () => {
      handlers.onReopen(row);
    },
  };
}

function restoreAction(args: PrimaryActionArgs): RowPrimaryAction {
  const { row, t, restoreLabel, handlers } = args;
  return {
    label: restoreLabel,
    ariaLabel: actionLabel(t("actions.unarchivePeriod"), args),
    variant: "outline",
    testId: `action-unarchive-${row.id}`,
    onClick: () => {
      handlers.onUnarchive(row);
    },
  };
}

function primaryActionFor(args: PrimaryActionArgs): RowPrimaryAction | undefined {
  const { periodState, canReopen } = args.row;
  if (periodState === "open") return publishAction(args);
  if (periodState === "published" && canReopen) return reopenAction(args);
  if (periodState === "archived") return restoreAction(args);
  return undefined;
}

function canDeletePeriod(row: PeriodListItem): boolean {
  return (
    row.periodState !== "published" &&
    row.periodState !== "archived" &&
    row.periodStatus !== "reopened"
  );
}

interface MenuLabels {
  readonly archive: string;
  readonly delete: string;
}

// Row-bound action commands: one-line entries inside the action descriptors.
function bindRowTrigger(
  act: (row: PeriodListItem, trigger?: HTMLElement | null) => void,
  row: PeriodListItem,
): (trigger: HTMLButtonElement) => void {
  return (trigger) => {
    act(row, trigger);
  };
}

function bindRowAction(
  act: (row: PeriodListItem, trigger?: HTMLElement | null) => void,
  row: PeriodListItem,
): () => void {
  return () => {
    act(row);
  };
}

function menuItemsFor(
  row: PeriodListItem,
  labels: MenuLabels,
  handlers: Pick<PeriodActionHandlers, "onArchive" | "onDelete">,
): readonly RowActionItem[] {
  return [
    ...(row.canArchive
      ? [
          {
            key: "archive",
            label: labels.archive,
            testId: `action-archive-${row.id}`,
            onSelect: bindRowTrigger(handlers.onArchive, row),
          },
        ]
      : []),
    ...(canDeletePeriod(row)
      ? [
          {
            key: "delete",
            label: labels.delete,
            destructive: true,
            testId: `action-delete-${row.id}`,
            onSelect: bindRowTrigger(handlers.onDelete, row),
          },
        ]
      : []),
  ];
}

interface ActionIconRowProps extends PeriodActionHandlers {
  readonly row: PeriodListItem;
}

function PeriodRowActions({ row, ...handlers }: ActionIconRowProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  const common = useTranslations("common");
  const locale = useAppLocale();

  return (
    <RowActions
      name={periodRange(row, locale)}
      menuTestId={`action-menu-trigger-${row.id}`}
      edit={{
        ariaLabel: actionLabel(t("actions.editPeriod"), { row, locale, t }),
        onClick: bindRowAction(handlers.onEdit, row),
        testId: `action-edit-${row.id}`,
      }}
      primaryAction={primaryActionFor({
        row,
        locale,
        t,
        restoreLabel: common("actions.restoreFromArchive"),
        handlers,
      })}
      items={menuItemsFor(
        row,
        { archive: common("actions.archive"), delete: common("actions.delete") },
        handlers,
      )}
      wrapBelowLg
    />
  );
}

export function ActionIconRow(props: ActionIconRowProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  const range = periodRange(props.row, locale);
  return (
    <div
      role="group"
      className="max-md:[&_button[data-size=sm]]:px-2"
      aria-label={t("actions.groupAria", { range })}
      data-testid={`action-icons-${props.row.id}`}
    >
      <PeriodRowActions
        row={props.row}
        onPublish={props.onPublish}
        onReopen={props.onReopen}
        onArchive={props.onArchive}
        onUnarchive={props.onUnarchive}
        onDelete={props.onDelete}
        onEdit={props.onEdit}
      />
    </div>
  );
}
