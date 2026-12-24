"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { ActiveActivityRow } from "../active-activity-row";

interface ActivitiesTableProps {
  readonly activeActivities: readonly ProjectActivity[];
  readonly isFiltering: boolean;
  readonly archivedActivities: readonly ProjectActivity[];
  readonly groupNameById: ReadonlyMap<string, string>;
  readonly users: readonly AdminUserView[];
  readonly expandedId: string | null;
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (activity: ProjectActivity) => void;
  readonly onArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => void;
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
  readonly restoringId: string | undefined;
  readonly onAdd: () => void;
}

export function ActivitiesTable({
  activeActivities,
  isFiltering,
  archivedActivities,
  groupNameById,
  users,
  expandedId,
  onToggleExpand,
  onEdit,
  onArchive,
  onRestore,
  isArchiving,
  restoringId,
  onAdd,
}: ActivitiesTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <>
      <div className="space-y-3" data-testid="activities-table">
        {activeActivities.length === 0 ? (
          <ActivitiesEmpty isFiltering={isFiltering} onAdd={onAdd} />
        ) : (
          activeActivities.map((activity) => (
            <ActiveActivityRow
              key={activity.id}
              activity={activity}
              groupName={groupNameById.get(activity.groupId) ?? t("activities.unknownGroup")}
              users={users}
              isExpanded={expandedId === activity.id}
              onToggleExpand={onToggleExpand}
              onEdit={onEdit}
              onArchive={onArchive}
              isArchiving={isArchiving}
            />
          ))
        )}
      </div>

      <ArchivedActivityList
        archivedActivities={archivedActivities}
        onRestore={onRestore}
        isArchiving={isArchiving}
        restoringId={restoringId}
      />
    </>
  );
}

function ActivitiesEmpty({ isFiltering, onAdd }: { isFiltering: boolean; onAdd: () => void }) {
  const t = useTranslations("adminCore");
  if (isFiltering) return <EmptyState title={t("activities.emptySearch")} />;
  return (
    <SetupEmptyState
      title={t("activities.empty")}
      needs={["groups"]}
      addLabel={t("activities.add")}
      onAdd={onAdd}
    />
  );
}

function ArchivedActivityList({
  archivedActivities,
  onRestore,
  isArchiving,
  restoringId,
}: {
  readonly archivedActivities: readonly ProjectActivity[];
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
  readonly restoringId: string | undefined;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  if (archivedActivities.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
        {t("activities.archivedHeading", { count: archivedActivities.length })}
      </h3>
      {archivedActivities.map((activity) => (
        <div
          key={activity.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3"
        >
          <span className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
            {activity.name}
          </span>
          <RowActions
            name={activity.name}
            primaryAction={{
              label: common("actions.restoreFromArchive"),
              ariaLabel: t("activities.restoreAria", { name: activity.name }),
              variant: "outline",
              onClick: () => onRestore(activity),
              disabled: isArchiving && activity.id !== restoringId,
              busy: activity.id === restoringId,
              testId: `restore-activity-${activity.id}`,
            }}
          />
        </div>
      ))}
    </div>
  );
}
