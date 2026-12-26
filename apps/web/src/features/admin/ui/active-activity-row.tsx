"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { WholeWords } from "../../../shared/ui/layout/whole-words";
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
      className="min-w-0 break-words text-xs text-[var(--color-foreground)]"
      data-testid="activity-leads"
    >
      {label}
    </span>
  );
}

interface LeadsDisclosureProps {
  readonly activity: ProjectActivity;
  readonly isExpanded: boolean;
  readonly onToggleExpand: (id: string) => void;
  readonly toggleId: string;
  readonly panelId: string;
}

function ExpandLeadsButton({
  activity,
  isExpanded,
  onToggleExpand,
  toggleId,
  panelId,
}: LeadsDisclosureProps) {
  const t = useTranslations("adminCore");
  return (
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
  );
}

function ActivityLinks({ activity }: { readonly activity: ProjectActivity }) {
  const t = useTranslations("adminCore");
  const linkedNames = activity.linkedProducts.map((link) => link.productName).join(", ");
  return (
    <span className="block break-words text-xs text-[var(--color-muted-foreground)]">
      {linkedNames
        ? t("activities.linkedProducts", { names: linkedNames })
        : t("activities.noLinkedProducts")}
      {activity.jiraAccounts.length > 0
        ? t("activities.jiraSuffix", { accounts: activity.jiraAccounts.join(", ") })
        : ""}
    </span>
  );
}

function ActivitySummary({
  groupName,
  users,
  ...disclosure
}: LeadsDisclosureProps & {
  readonly groupName: string;
  readonly users: readonly AdminUserView[];
}) {
  const t = useTranslations("adminCore");
  const { activity } = disclosure;
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2">
      <ExpandLeadsButton {...disclosure} />
      <div className="min-w-0 grow basis-40 space-y-2">
        <div data-slot="catalog-summary" className="space-y-1">
          <div className="break-words text-sm font-semibold text-[var(--color-foreground)]">
            <WholeWords text={activity.name} />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <span className="min-w-0 break-words text-xs text-[var(--color-muted-foreground)]">
              {t("activities.groupLabel", { name: groupName })}
            </span>
            <LeadNotice activity={activity} users={users} />
          </div>
        </div>
        <ActivityLinks activity={activity} />
      </div>
    </div>
  );
}

type ActivityActionsProps = Pick<
  ActiveActivityRowProps,
  "activity" | "onEdit" | "onArchive" | "isArchiving"
>;

function archiveItem({ activity, onArchive, isArchiving }: ActivityActionsProps, label: string) {
  return {
    key: "archive",
    label,
    testId: `archive-activity-${activity.id}`,
    disabled: isArchiving,
    onSelect: (trigger?: HTMLButtonElement) => {
      onArchive(activity, trigger);
    },
  };
}

function ActivityRowActions(props: ActivityActionsProps) {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const { activity, onEdit } = props;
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
        items={[archiveItem(props, common("actions.archive"))]}
      />
    </div>
  );
}

function LeadsPanel({
  activity,
  users,
  isExpanded,
  toggleId,
  panelId,
}: Pick<ActiveActivityRowProps, "activity" | "users" | "isExpanded"> & {
  readonly toggleId: string;
  readonly panelId: string;
}) {
  return (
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
  );
}

export function ActiveActivityRow(props: ActiveActivityRowProps): JSX.Element {
  const toggleId = `admin-activity-${props.activity.id}-lead-attachments-toggle`;
  const panelId = `admin-activity-${props.activity.id}-lead-attachments-panel`;

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] transition-shadow hover:shadow-sm">
      <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <ActivitySummary {...props} toggleId={toggleId} panelId={panelId} />
        <ActivityRowActions {...props} />
      </div>
      <LeadsPanel {...props} toggleId={toggleId} panelId={panelId} />
    </div>
  );
}
