"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import { ActiveActivityRow } from "../active-activity-row";
import type { ActivityArchiveScope } from "../products-tab/use-activities-tab-state";

interface ActivitiesTableProps {
  readonly activeActivities: readonly ProjectActivity[];
  readonly isFiltering: boolean;
  readonly archiveScope: ActivityArchiveScope;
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

export function ActivitiesTable(props: ActivitiesTableProps): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <>
      {props.archiveScope !== "archived" && (
        <div className="space-y-4" data-testid="activities-table">
          <ActiveActivityList {...props} unknownGroup={t("activities.unknownGroup")} />
        </div>
      )}
      <ArchivedActivityList {...props} />
    </>
  );
}

interface ActiveActivityListProps {
  readonly activeActivities: readonly ProjectActivity[];
  readonly isFiltering: boolean;
  readonly groupNameById: ReadonlyMap<string, string>;
  readonly users: readonly AdminUserView[];
  readonly expandedId: string | null;
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (activity: ProjectActivity) => void;
  readonly onArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => void;
  readonly isArchiving: boolean;
  readonly onAdd: () => void;
  readonly unknownGroup: string;
}

function ActiveActivityList(props: ActiveActivityListProps) {
  if (props.activeActivities.length === 0) {
    // The message stays even while the archive lists its own rows
    // (openspec: list-empty-state-fidelity, "Active Activity empty state
    // follows the search filter"): the reader must learn that no active
    // activity exists or matches, not infer it from an empty stretch above.
    return <ActivitiesEmpty isFiltering={props.isFiltering} onAdd={props.onAdd} />;
  }
  return (
    <>
      {props.activeActivities.map((activity) => (
        <ActiveActivityRow
          key={activity.id}
          activity={activity}
          groupName={props.groupNameById.get(activity.groupId) ?? props.unknownGroup}
          users={props.users}
          isExpanded={props.expandedId === activity.id}
          onToggleExpand={props.onToggleExpand}
          onEdit={props.onEdit}
          onArchive={props.onArchive}
          isArchiving={props.isArchiving}
        />
      ))}
    </>
  );
}

function ActivitiesEmpty({
  isFiltering,
  onAdd,
}: {
  readonly isFiltering: boolean;
  readonly onAdd: () => void;
}) {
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

interface ArchivedActivityListProps {
  readonly archivedActivities: readonly ProjectActivity[];
  readonly archiveScope: ActivityArchiveScope;
  readonly isFiltering: boolean;
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
  readonly restoringId: string | undefined;
}

function ArchivedActivityList(props: ArchivedActivityListProps) {
  const t = useTranslations("adminCore");
  if (props.archiveScope === "active") return null;
  if (props.archivedActivities.length === 0) {
    // The archive-only view has no active list above it, so it keeps its own
    // empty state instead of leaving the tab blank.
    return props.archiveScope === "archived" ? (
      <ArchivedActivitiesEmptyState isFiltering={props.isFiltering} />
    ) : null;
  }
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-[var(--color-muted-foreground)]">
        {t("activities.archivedHeading", { count: props.archivedActivities.length })}
      </h3>
      {props.archivedActivities.map((activity) => (
        <ArchivedActivityRow
          key={activity.id}
          activity={activity}
          onRestore={props.onRestore}
          isArchiving={props.isArchiving}
          restoringId={props.restoringId}
        />
      ))}
    </div>
  );
}

function ArchivedActivitiesEmptyState({ isFiltering }: { readonly isFiltering: boolean }) {
  const t = useTranslations("adminCore");
  return (
    <EmptyState
      title={isFiltering ? t("activities.emptySearch") : t("activities.archivedEmpty")}
      data-testid="activities-archived-empty"
    />
  );
}

interface ArchivedActivityRowProps {
  readonly activity: ProjectActivity;
  readonly onRestore: (activity: ProjectActivity) => void;
  readonly isArchiving: boolean;
  readonly restoringId: string | undefined;
}

function ArchivedActivityRow(props: ArchivedActivityRowProps) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-background)] px-4 py-3">
      <span className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
        {props.activity.name}
      </span>
      <RowActions
        name={props.activity.name}
        primaryAction={{
          label: common("actions.restoreFromArchive"),
          ariaLabel: t("activities.restoreAria", { name: props.activity.name }),
          variant: "outline",
          onClick: () => {
            props.onRestore(props.activity);
          },
          disabled: props.isArchiving && props.activity.id !== props.restoringId,
          busy: props.activity.id === props.restoringId,
          testId: `restore-activity-${props.activity.id}`,
        }}
      />
    </div>
  );
}
