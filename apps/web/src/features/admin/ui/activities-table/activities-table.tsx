"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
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
  readonly onArchive: (activity: ProjectActivity) => void;
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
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
}: ActivitiesTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <>
      <div className="space-y-3" data-testid="activities-table">
        {activeActivities.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {isFiltering ? t("activities.emptySearch") : t("activities.empty")}
          </p>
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
      />
    </>
  );
}

function ArchivedActivityList({
  archivedActivities,
  onRestore,
  isArchiving,
}: {
  readonly archivedActivities: readonly ProjectActivity[];
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
}) {
  const t = useTranslations("adminCore");
  if (archivedActivities.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
        {t("activities.archivedHeading", { count: archivedActivities.length })}
      </h3>
      {archivedActivities.map((activity) => (
        <div
          key={activity.id}
          className="flex items-center justify-between rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3"
        >
          <span className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
            {activity.name}
          </span>
          <button
            type="button"
            onClick={() => onRestore(activity)}
            disabled={isArchiving}
            className="btn-press inline-flex min-h-[34px] max-md:min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--card-surface-border)] bg-[var(--color-card)] px-3 text-compact font-semibold text-[var(--color-brand-accent)] transition-colors hover:border-[var(--color-border-accent-hover)] hover:bg-[var(--color-success)] disabled:cursor-not-allowed disabled:opacity-50"
            aria-label={t("activities.restoreAria", { name: activity.name })}
          >
            {t("activities.restore")}
          </button>
        </div>
      ))}
    </div>
  );
}
