"use client";

import { Badge } from "@weeklyreport/ui/components/ui/badge";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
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

function GroupsTableHead() {
  const t = useTranslations("adminCore");
  return (
    <TableHeader className="sr-only sm:not-sr-only">
      <TableRow>
        <TableHead>{t("groups.colName")}</TableHead>
        <TableHead>{t("groups.colDescription")}</TableHead>
        <TableHead>{t("groups.colLeader")}</TableHead>
        <TableHead>{t("groups.colStatus")}</TableHead>
        <TableHead className="text-right">{t("groups.colActions")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

export function GroupsTable(props: GroupsTableProps): JSX.Element {
  const { groups, headById, activeGroupCount } = props;
  const t = useTranslations("adminCore");
  return (
    <Table
      label={t("groups.title")}
      className="table-fixed sm:table-auto"
      data-testid="groups-table"
    >
      <GroupsTableHead />
      <tbody className="block sm:table-row-group">
        {groups.map((group) => (
          <GroupRow
            key={group.id}
            group={group}
            headName={group.headUserId ? (headById.get(group.headUserId)?.name ?? "—") : "—"}
            // The last active group must stay unarchivable, so the action is
            // withheld rather than rendered disabled.
            canArchive={!group.archived && activeGroupCount > 1}
            restoringId={props.restoringId}
            onEdit={props.onEdit}
            onArchive={props.onArchive}
            onRestore={props.onRestore}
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
  { group, canArchive, onArchive }: GroupRowProps,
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

type RestoreInput = Pick<GroupRowProps, "group" | "restoringId" | "onRestore">;

function useRestoreAction({ group, restoringId, onRestore }: RestoreInput) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  if (!group.archived) return undefined;
  return {
    label: common("actions.restoreFromArchive"),
    ariaLabel: t("groups.restoreAria", { name: group.name }),
    variant: "outline" as const,
    testId: `restore-group-${group.id}`,
    busy: restoringId === group.id,
    // One restore runs at a time, so the other rows wait.
    disabled: restoringId !== undefined && restoringId !== group.id,
    onClick: () => {
      onRestore(group);
    },
  };
}

function GroupActions(props: GroupRowProps) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const { group, onEdit } = props;
  const restore = useRestoreAction(props);
  return (
    <RowActions
      name={group.name}
      edit={{
        ariaLabel: t("groups.editAria", { name: group.name }),
        onClick: () => {
          onEdit(group);
        },
        testId: `edit-group-${group.id}`,
      }}
      primaryAction={restore}
      items={groupMenuItems(props, common("actions.archive"))}
    />
  );
}

function LabelledCell({
  className,
  label,
  children,
}: {
  readonly className: string;
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <TableCell className={className}>
      <span className={MOBILE_LABEL_CLASS}>{label}</span>
      {children}
    </TableCell>
  );
}

function DescriptionCell({ description }: { readonly description: string | null }) {
  const t = useTranslations("adminCore");
  // An empty description shows the dash too.
  const shown = description === null || description === "" ? "—" : description;
  return (
    <LabelledCell
      className={`${CELL_CLASS} col-span-full text-[var(--color-muted-foreground)]`}
      label={t("groups.colDescription")}
    >
      <span className="block break-words">{shown}</span>
    </LabelledCell>
  );
}

function GroupRow(props: GroupRowProps): JSX.Element {
  const t = useTranslations("adminCore");
  const { group, headName } = props;

  return (
    <TableRow className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] sm:table-row sm:py-0">
      <TableCell
        className={`${CELL_CLASS} col-span-full font-medium text-[var(--color-foreground)]`}
      >
        <span className="block break-words">
          <WholeWords text={group.name} />
        </span>
      </TableCell>
      <DescriptionCell description={group.description} />
      <LabelledCell
        className={`${CELL_CLASS} text-[var(--color-foreground)]`}
        label={t("groups.colLeader")}
      >
        <span className="block break-words">{headName}</span>
      </LabelledCell>
      <LabelledCell className={CELL_CLASS} label={t("groups.colStatus")}>
        <GroupStatus archived={group.archived} />
      </LabelledCell>
      <TableCell className={`${CELL_CLASS} col-span-full pt-3 text-right sm:pt-3`}>
        <GroupActions {...props} />
      </TableCell>
    </TableRow>
  );
}
