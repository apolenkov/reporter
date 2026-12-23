"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { type RowActionItem, RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";

interface GroupsTableProps {
  readonly groups: readonly AdminGroupView[];
  readonly headById: ReadonlyMap<string, AdminUserView>;
  readonly activeGroupCount: number;
  readonly restoringId: string | undefined;
  readonly onEdit: (group: AdminGroupView) => void;
  readonly onArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => void;
  readonly onRestore: (group: AdminGroupView) => void;
}

const CELL_CLASS = "min-w-0 px-3 py-1 sm:px-4 sm:py-3";
const MOBILE_LABEL_CLASS = "mb-1 block text-xs font-semibold sm:hidden";

export function GroupsTable({
  groups,
  headById,
  activeGroupCount,
  restoringId,
  onEdit,
  onArchive,
  onRestore,
}: GroupsTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <Table
      label={t("groups.title")}
      className="table-fixed sm:table-auto"
      data-testid="groups-table"
    >
      <TableHeader className="sr-only sm:not-sr-only">
        <TableRow>
          <TableHead>{t("groups.colName")}</TableHead>
          <TableHead>{t("groups.colDescription")}</TableHead>
          <TableHead>{t("groups.colLeader")}</TableHead>
          <TableHead>{t("groups.colStatus")}</TableHead>
          <TableHead className="text-right">{t("groups.colActions")}</TableHead>
        </TableRow>
      </TableHeader>
      <tbody className="block sm:table-row-group">
        {groups.map((group) => (
          <GroupRow
            key={group.id}
            group={group}
            headName={group.headUserId ? (headById.get(group.headUserId)?.name ?? "—") : "—"}
            // The last active group must stay unarchivable, so the action is
            // withheld rather than rendered disabled.
            canArchive={!group.archived && activeGroupCount > 1}
            restoringId={restoringId}
            onEdit={onEdit}
            onArchive={onArchive}
            onRestore={onRestore}
          />
        ))}
      </tbody>
    </Table>
  );
}

interface GroupRowProps {
  readonly group: AdminGroupView;
  readonly headName: string;
  readonly canArchive: boolean;
  readonly restoringId: string | undefined;
  readonly onEdit: (group: AdminGroupView) => void;
  readonly onArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => void;
  readonly onRestore: (group: AdminGroupView) => void;
}

function GroupStatus({ archived }: { readonly archived: boolean }): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <Badge tone={archived ? "neutral" : "success"}>
      {archived ? t("groups.statusArchived") : t("groups.statusActive")}
    </Badge>
  );
}

function groupMenuItems(
  group: AdminGroupView,
  canArchive: boolean,
  onArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => void,
  archiveLabel: string,
): readonly RowActionItem[] {
  if (!canArchive) return [];
  return [
    {
      key: "archive",
      label: archiveLabel,
      testId: `archive-group-${group.id}`,
      onSelect: (trigger) => {
        onArchive(group, trigger);
      },
    },
  ];
}

function GroupRow({
  group,
  headName,
  canArchive,
  restoringId,
  onEdit,
  onArchive,
  onRestore,
}: GroupRowProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const menuItems = groupMenuItems(group, canArchive, onArchive, common("actions.archive"));

  return (
    <TableRow className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] sm:table-row sm:py-0">
      <TableCell
        className={`${CELL_CLASS} col-span-full font-medium text-[var(--color-foreground)]`}
      >
        <span className="block break-words hyphens-auto">{group.name}</span>
      </TableCell>
      <TableCell className={`${CELL_CLASS} col-span-full text-[var(--color-muted-foreground)]`}>
        <span className={MOBILE_LABEL_CLASS}>{t("groups.colDescription")}</span>
        <span className="block break-words hyphens-auto">{group.description || "—"}</span>
      </TableCell>
      <TableCell className={`${CELL_CLASS} text-[var(--color-foreground)]`}>
        <span className={MOBILE_LABEL_CLASS}>{t("groups.colLeader")}</span>
        <span className="block break-words hyphens-auto">{headName}</span>
      </TableCell>
      <TableCell className={CELL_CLASS}>
        <span className={MOBILE_LABEL_CLASS}>{t("groups.colStatus")}</span>
        <GroupStatus archived={group.archived} />
      </TableCell>
      <TableCell className={`${CELL_CLASS} col-span-full pt-3 text-right sm:pt-3`}>
        <RowActions
          name={group.name}
          edit={{
            ariaLabel: t("groups.editAria", { name: group.name }),
            onClick: () => {
              onEdit(group);
            },
            testId: `edit-group-${group.id}`,
          }}
          primaryAction={
            group.archived
              ? {
                  label: common("actions.restoreFromArchive"),
                  ariaLabel: t("groups.restoreAria", { name: group.name }),
                  variant: "outline",
                  testId: `restore-group-${group.id}`,
                  busy: restoringId === group.id,
                  // One restore runs at a time, so the other rows wait.
                  disabled: restoringId !== undefined && restoringId !== group.id,
                  onClick: () => {
                    onRestore(group);
                  },
                }
              : undefined
          }
          items={menuItems}
        />
      </TableCell>
    </TableRow>
  );
}
