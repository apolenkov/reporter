import type { AppSettings } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import { AiTab } from "../../../organization";
import { PeriodsTab } from "../../../period";
import { ReopenTab } from "../../../review";
import type { AdminTab } from "../../model/admin-tab-dependencies";
import type { AdminReminderView } from "../../model/admin-types/admin-types";
import type { MappedAdminSnapshot } from "../../model/admin-types/admin-types";
import { ActionLogTab } from "../action-log-tab";
import { ActivitiesTab } from "../activities-tab";
import { GroupsTab } from "../groups/groups-tab";
import { JobsTab } from "../jobs-tab/jobs-tab";
import { ProductsTab } from "../products-tab/products-tab";
import { SettingsTab } from "../products-tab/settings-tab";
import { RemindersTab } from "../reminders/reminders-tab/reminders-tab";
import { UsersTab } from "../use-products-tab-state/users-tab";
import { AdminQueryIssue } from "./admin-query-issue";
import { AdminTabSkeleton } from "./admin-skeleton";

const TABLE_SKELETON = "table" as const;
const ADMIN_CORE_NAMESPACE = "adminCore" as const;
const LOAD_SETTINGS_ERROR = "shell.loadSettingsError" as const;

interface AdminPanelContentProps {
  readonly activeTab: AdminTab;
  readonly productFilter?: string | null | undefined;
  readonly data?: MappedAdminSnapshot | undefined;
  readonly settings?: AppSettings | undefined;
  readonly snapshotError: boolean;
  readonly settingsError: boolean;
  readonly retrySnapshot: () => void;
  readonly retrySettings: () => void;
}

function SettingsContent(props: AdminPanelContentProps) {
  const t = useTranslations(ADMIN_CORE_NAMESPACE);
  if (props.settingsError) {
    return <AdminQueryIssue description={t(LOAD_SETTINGS_ERROR)} onRetry={props.retrySettings} />;
  }
  return props.settings ? (
    <SettingsTab settings={props.settings} />
  ) : (
    <AdminTabSkeleton variant="form" />
  );
}

function PeriodsContent(props: AdminPanelContentProps) {
  const t = useTranslations(ADMIN_CORE_NAMESPACE);
  if (props.settingsError) {
    return <AdminQueryIssue description={t(LOAD_SETTINGS_ERROR)} onRetry={props.retrySettings} />;
  }
  const snapshotIssue = (retryLists?: () => void) => (
    <AdminQueryIssue
      description={t("shell.loadAdminError")}
      onRetry={() => {
        props.retrySnapshot();
        retryLists?.();
      }}
    />
  );
  return props.settings ? (
    <PeriodsTab
      periodLengthDays={props.settings.periodLengthDays}
      timeZone={props.settings.defaultTimezone}
      snapshotIssue={props.snapshotError ? snapshotIssue : undefined}
    />
  ) : (
    <AdminTabSkeleton variant={TABLE_SKELETON} />
  );
}

function groupRulesByPolicyId(
  rules: readonly AdminReminderView[],
): Readonly<Record<string, readonly AdminReminderView[]>> {
  return Object.fromEntries(Map.groupBy(rules, (rule) => rule.policyId));
}

function RemindersContent(props: AdminPanelContentProps) {
  const t = useTranslations(ADMIN_CORE_NAMESPACE);
  if (props.snapshotError || props.settingsError) {
    const retry = () => {
      if (props.snapshotError) props.retrySnapshot();
      if (props.settingsError) props.retrySettings();
    };
    return <AdminQueryIssue description={t("shell.loadRemindersError")} onRetry={retry} />;
  }
  if (!props.data || !props.settings) {
    return <AdminTabSkeleton variant={TABLE_SKELETON} />;
  }

  return (
    <RemindersTab
      policies={props.data.policies}
      derivedRulesByPolicyId={groupRulesByPolicyId(props.data.reminders)}
      executions={props.data.executions}
      defaultTimezone={props.settings.defaultTimezone}
    />
  );
}

interface SnapshotTabProps {
  readonly activeTab: AdminTab;
  readonly productFilter: string | null | undefined;
  readonly data: MappedAdminSnapshot;
}

function SnapshotTab(props: SnapshotTabProps) {
  if (props.activeTab === "users") {
    return <UsersTab users={props.data.users} groups={props.data.groups} />;
  }
  if (props.activeTab === "groups") {
    return (
      <GroupsTab
        groups={props.data.groups}
        users={props.data.users}
        products={props.data.products}
      />
    );
  }
  if (props.activeTab === "activities") {
    return (
      <ActivitiesTab
        groups={props.data.groups}
        users={props.data.users}
        products={props.data.products}
      />
    );
  }
  return (
    <ProductsTab
      products={props.data.products}
      users={props.data.users}
      productFilter={props.productFilter}
    />
  );
}

function SnapshotContent(props: AdminPanelContentProps) {
  const t = useTranslations(ADMIN_CORE_NAMESPACE);
  if (props.snapshotError) {
    return (
      <AdminQueryIssue description={t("shell.loadAdminError")} onRetry={props.retrySnapshot} />
    );
  }
  if (!props.data) {
    const tab = props.activeTab;
    const catalog = tab === "users" || tab === "groups" || tab === "products" ? tab : undefined;
    return <AdminTabSkeleton variant={TABLE_SKELETON} catalog={catalog} />;
  }

  return (
    <SnapshotTab
      activeTab={props.activeTab}
      data={props.data}
      productFilter={props.productFilter}
    />
  );
}

export function AdminPanelContent(props: AdminPanelContentProps): JSX.Element {
  const timeZone = useOrganizationTimeZone();
  switch (props.activeTab) {
    case "ai":
      return <AiTab />;
    case "settings":
      return <SettingsContent {...props} />;
    case "reminders":
      return <RemindersContent {...props} />;
    case "periods":
      return <PeriodsContent {...props} />;
    case "reopen":
      return <ReopenTab timeZone={timeZone} />;
    case "jobs":
      return <JobsTab timeZone={timeZone} />;
    case "actions":
      return (
        <ActionLogTab periods={props.data?.periods} users={props.data?.users} timeZone={timeZone} />
      );
    case "users":
    case "groups":
    case "activities":
    case "products":
    default:
      return <SnapshotContent {...props} />;
  }
}
