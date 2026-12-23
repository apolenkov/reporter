"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { RotatingChevron } from "../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import { RowActions } from "../../../shared/ui/row-actions/row-actions";
import type { AdminUserView } from "../model/admin-types/admin-types";
import { ActivityLeadsEditor } from "./activities-table/activity-leads-editor";

interface ActiveActivityRowProps {
  readonly activity: ProjectActivity;
  readonly groupName: string;
  readonly users: readonly AdminUserView[];
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly onEdit: (activity: ProjectActivity) => void;
  readonly onArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => void;
  readonly isArchiving: boolean;
}

function leadNames(activity: ProjectActivity, users: readonly AdminUserView[]): string[] {
  return activity.leadIds.flatMap((leadId) => {
    const user = users.find((candidate) => candidate.id === leadId);
    return user ? [user.name] : [];
  });
}

function LeadNotice({
  activity,
  users,
}: {
  readonly activity: ProjectActivity;
  readonly users: readonly AdminUserView[];
}): JSX.Element {
  const t = useTranslations("adminCore");
  const names = leadNames(activity, users);
  const [first] = names;
  if (first === undefined) {
    return (
      <Badge tone="atRisk" className="w-fit px-2" data-testid="activity-no-lead">
        {t("activities.noLead")}
      </Badge>
    );
  }
  const additional = activity.leadIds.length - 1;
  const label = additional <= 0 ? first : `${first} +${additional}`;
  return (
    <span
      className="min-w-0 break-words hyphens-auto text-xs text-[var(--color-foreground)]"
      data-testid="activity-leads"
    >
      {label}
    </span>
  );
}

function ActivitySummary({
  activity,
  groupName,
  users,
  isExpanded,
  onToggleExpand,
  toggleId,
  panelId,
}: {
  readonly activity: ProjectActivity;
  readonly groupName: string;
  readonly users: readonly AdminUserView[];
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly toggleId: string;
  readonly panelId: string;
}) {
  const t = useTranslations("adminCore");
  const linkedNames = activity.linkedProducts.map((link) => link.productName).join(", ");

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-1">
      <Button
        variant="bare"
        id={toggleId}
        type="button"
        onClick={() => {
          onToggleExpand(activity.id);
        }}
        className="flex h-7 w-7 max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] shrink-0 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-muted)]"
        aria-label={
          isExpanded
            ? t("activities.collapseLeadsAria", { name: activity.name })
            : t("activities.expandLeadsAria", { name: activity.name })
        }
        aria-expanded={isExpanded}
        aria-controls={panelId}
      >
        <RotatingChevron expanded={isExpanded} />
      </Button>
      <div className="min-w-0 grow basis-40 space-y-1">
        <div className="break-words hyphens-auto text-sm font-semibold text-[var(--color-foreground)]">
          {activity.name}
        </div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="min-w-0 break-words hyphens-auto text-xs text-[var(--color-muted-foreground)]">
            {t("activities.groupLabel", { name: groupName })}
          </span>
          <LeadNotice activity={activity} users={users} />
        </div>
        <span className="block break-words hyphens-auto text-xs text-[var(--color-muted-foreground)]">
          {linkedNames
            ? t("activities.linkedProducts", { names: linkedNames })
            : t("activities.noLinkedProducts")}
          {activity.jiraAccounts.length > 0
            ? t("activities.jiraSuffix", { accounts: activity.jiraAccounts.join(", ") })
            : ""}
        </span>
      </div>
    </div>
  );
}

function ActivityRowActions({
  activity,
  onEdit,
  onArchive,
  isArchiving,
}: {
  readonly activity: ProjectActivity;
  readonly onEdit: (activity: ProjectActivity) => void;
  readonly onArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => void;
  readonly isArchiving: boolean;
}) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  return (
    <div className="md:shrink-0">
      <RowActions
        name={activity.name}
        menuTestId={`activity-row-menu-${activity.id}`}
        edit={{
          ariaLabel: t("activities.editAria", { name: activity.name }),
          onClick: () => {
            onEdit(activity);
          },
        }}
        items={[
          {
            key: "archive",
            label: common("actions.archive"),
            testId: `archive-activity-${activity.id}`,
            disabled: isArchiving,
            onSelect: (trigger) => {
              onArchive(activity, trigger);
            },
          },
        ]}
      />
    </div>
  );
}

export function ActiveActivityRow({
  activity,
  groupName,
  users,
  isExpanded,
  onToggleExpand,
  onEdit,
  onArchive,
  isArchiving,
}: ActiveActivityRowProps): JSX.Element {
  const toggleId = `admin-activity-${activity.id}-lead-attachments-toggle`;
  const panelId = `admin-activity-${activity.id}-lead-attachments-panel`;

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] transition-shadow hover:shadow-sm">
      <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <ActivitySummary
          activity={activity}
          groupName={groupName}
          users={users}
          isExpanded={isExpanded}
          onToggleExpand={onToggleExpand}
          toggleId={toggleId}
          panelId={panelId}
        />
        <ActivityRowActions
          activity={activity}
          onEdit={onEdit}
          onArchive={onArchive}
          isArchiving={isArchiving}
        />
      </div>

      <div
        id={panelId}
        role="region"
        aria-labelledby={toggleId}
        aria-hidden={!isExpanded}
        className="grid transition-[grid-template-rows] duration-300 motion-reduce:transition-none"
        style={{ gridTemplateRows: isExpanded ? "1fr" : "0fr" }}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="border-t border-[var(--color-border)] px-4 pb-4 pt-3">
            {isExpanded && <ActivityLeadsEditor activity={activity} users={users} />}
          </div>
        </div>
      </div>
    </div>
  );
}
