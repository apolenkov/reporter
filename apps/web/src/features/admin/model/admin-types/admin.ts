// Maps admin wire models to tab-owned presentation models. Snapshot products
// get an empty stage grid because assignments load separately.

import type { QueryClient } from "@tanstack/react-query";
import type {
  AdminProject,
  AdminSnapshot,
  AdminUser,
  ReminderPolicy,
  ReportingGroup,
} from "@weeklyreport/shared";
import { STAGE_NAMES } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { mapReminder } from "../admin-reminder-mapper";
import type {
  AdminGroupView,
  AdminProductView,
  AdminReminderExecutionView,
  AdminReminderPolicyView,
  AdminUserView,
  MappedAdminSnapshot,
  StageAssignment,
} from "./admin-types";

export type { AdminReminderPolicyFormInput } from "../admin-form-inputs";
export {
  toAdminProjectInput,
  toAdminUserInput,
  toReminderPolicyInput,
  toReportingGroupInput,
  UnresolvedProjectLeadError,
} from "../admin-form-inputs";
export type { MappedAdminSnapshot } from "./admin-types";

// ---- Helpers ----

function emptyStageGrid(): StageAssignment[] {
  return STAGE_NAMES.map((stage) => ({ stage, assigneeId: null }));
}

function mapUser(api: AdminUser, noOwningGroup: string): AdminUserView {
  return {
    id: api.id,
    name: api.name,
    lastName: api.lastName,
    firstName: api.firstName,
    middleName: api.middleName,
    position: api.position,
    email: api.email,
    role: api.role,
    groupId: api.reportingGroupId ?? null,
    department: api.reportingGroupName ?? noOwningGroup,
    isActive: api.isActive,
    updatedAt: api.updatedAt?.toISOString() ?? null,
  };
}

function mapGroup(api: ReportingGroup): AdminGroupView {
  return {
    id: api.id,
    name: api.name,
    description: api.description ?? null,
    archived: api.archived,
    headUserId: api.headUserId ?? null,
    updatedAt: api.updatedAt?.toISOString() ?? null,
  };
}

function mapProject(api: AdminProject, names: ReadonlyMap<string, string>): AdminProductView {
  return {
    id: api.id,
    name: api.name,
    ...("leadIds" in api
      ? {
          leadOwnerId: "",
          assignedLeads: api.leadIds.map((id) => ({ id, name: names.get(id) ?? "" })),
        }
      : { leadOwnerId: api.leadId }),
    status: api.archived ? "archived" : "active",
    // Stage assignments load separately via admin.listStageAssignments;
    // surface an empty 7-stage grid here.
    stages: emptyStageGrid(),
    updatedAt: api.updatedAt?.toISOString() ?? null,
  };
}

// Keep validity bounds as Dates so every editor input uses one formatter.
function mapReminderPolicy(api: ReminderPolicy): AdminReminderPolicyView {
  return {
    id: api.id,
    kind: api.kind,
    offsetMinutes: api.offsetMinutes,
    timezone: api.timezone,
    audience: api.audience,
    active: api.active,
    validFrom: api.validFrom,
    validUntil: api.validUntil,
  };
}

function mapReminderExecution(
  api: AdminSnapshot["reminderExecutions"][number],
): AdminReminderExecutionView {
  return {
    id: api.id,
    ruleId: api.ruleId,
    reportId: api.reportId,
    status: api.status,
    scheduledFor: api.scheduledFor,
    sentAt: api.sentAt,
    recipientEmail: api.recipientEmail,
    errorMessage: api.errorMessage,
  };
}

// ---- Public mappers ----

// Reminder status collapses to the tab's active boolean.
export function mapAdminSnapshot(
  api: AdminSnapshot,
  locale: AppLocale = "en",
): MappedAdminSnapshot {
  const noOwningGroup = createTranslatorFor(locale, "adminCore")("users.noOwningGroup");
  const names = new Map(api.users.map((user) => [user.id, user.name]));
  return {
    periods: api.periods,
    groups: api.groups.map(mapGroup),
    users: api.users.map((user) => mapUser(user, noOwningGroup)),
    products: api.projects.map((project) => mapProject(project, names)),
    reminders: api.reminderRules.map(mapReminder),
    // Policies are emitted by `admin.snapshot`.
    policies: api.policies.map(mapReminderPolicy),
    executions: api.reminderExecutions.map(mapReminderExecution),
  };
}

/** Reads the latest admin snapshot from the server and maps it for the tabs. */
export async function fetchAdminSnapshot(
  queryClient: QueryClient,
  trpc: TRPCProxy,
  locale: AppLocale = "en",
): Promise<MappedAdminSnapshot> {
  const snapshot = await queryClient.query({
    ...trpc.admin.snapshot.queryOptions(),
    staleTime: 0,
  });
  return mapAdminSnapshot(snapshot, locale);
}
