import type {
  AdminSnapshot,
  DbRole,
  ReminderAudience,
  ReminderPolicyKind,
  StageName,
} from "@weeklyreport/shared";

export type { StageName } from "@weeklyreport/shared";

export interface AdminUserView {
  id: string;
  // Stored display name, denormalized from the parts below.
  name: string;
  // Structured full-name parts (surname-first). last/first required, patronymic
  // optional. The Users table renders the short form; the avatar uses initials.
  lastName: string;
  firstName: string;
  middleName: string | null;
  // Admin-maintained HR job title, independent of `role`.
  position: string | null;
  email: string;
  role: DbRole;
  groupId: string | null;
  // Reporting-group display label (NOT an HR field — distinct from `position`).
  department: string;
  // Soft-deactivation flag from the API.
  isActive: boolean;
  // Row version marker from the API, used as expectedUpdatedAt when saving.
  updatedAt?: string | null;
}

export interface AdminGroupView {
  id: string;
  name: string;
  description: string | null;
  archived: boolean;
  headUserId: string | null;
  updatedAt?: string | null;
}

export interface StageAssignment {
  stage: StageName;
  assigneeId: string | null;
}

export interface AdminProductView {
  id: string;
  name: string;
  leadOwnerId: string;
  assignedLeads?: readonly { id: string; name: string }[];
  stages: StageAssignment[];
  status: "active" | "archived";
  updatedAt?: string | null;
}

export interface AdminReminderView {
  policyId: string;
  fireAt: Date;
  active: boolean;
}

// Wire shape 1:1; no name/description synthesis — editor shows every column.
export interface AdminReminderPolicyView {
  id: string;
  kind: ReminderPolicyKind;
  offsetMinutes: number;
  timezone: string;
  audience: ReminderAudience;
  active: boolean;
  validFrom: Date;
  // null means "forever" (no upper bound).
  validUntil: Date | null;
}

/** Read-only delivery facts shown alongside reminder policies. */
export type AdminReminderExecutionView = Pick<
  AdminSnapshot["reminderExecutions"][number],
  | "id"
  | "ruleId"
  | "reportId"
  | "status"
  | "scheduledFor"
  | "sentAt"
  | "recipientEmail"
  | "errorMessage"
>;

export type ActionPeriod = Pick<
  AdminSnapshot["periods"][number],
  "id" | "weekLabel" | "periodStart" | "periodEnd"
>;

export interface MappedAdminSnapshot {
  readonly periods?: readonly ActionPeriod[];
  groups: AdminGroupView[];
  users: AdminUserView[];
  products: AdminProductView[];
  reminders: AdminReminderView[];
  policies: AdminReminderPolicyView[];
  executions: AdminReminderExecutionView[];
}
