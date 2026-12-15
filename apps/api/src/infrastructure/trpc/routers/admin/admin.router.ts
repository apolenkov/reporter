import { router, type TrpcRouterOf } from "../../trpc/trpc.middleware.js";
import {
  type AdminAiPromptDeps,
  type AdminAiPromptProcedures,
  createAdminAiPromptProcedures,
} from "./ai-prompts.procedures.js";
import {
  type AdminAiProviderDeps,
  type AdminAiProviderProcedures,
  createAdminAiProviderProcedures,
} from "./ai-provider.procedures.js";
import {
  type AdminCatalogDeps,
  type AdminCatalogProcedures,
  createAdminCatalogProcedures,
} from "./catalog.procedures.js";
import {
  type ActionLogRouterRecord,
  type AdminOpsDeps,
  type AdminOpsProcedures,
  createAdminOpsProcedures,
  type JobsRouterRecord,
} from "./ops.procedures.js";
import {
  type AdminPeriodsDeps,
  type AdminPeriodsProcedures,
  createAdminPeriodsProcedures,
} from "./periods.procedures.js";
import {
  type AdminReminderPoliciesDeps,
  type AdminReminderPoliciesProcedures,
  createAdminReminderPoliciesProcedures,
} from "./reminder-policies.procedures.js";
import {
  type AdminSettingsDeps,
  type AdminSettingsProcedures,
  createAdminSettingsProcedures,
} from "./reopen-requests/settings.procedures.js";
import {
  type AdminUsersDeps,
  type AdminUsersProcedures,
  createAdminUsersProcedures,
} from "./reopen-requests/users.procedures.js";

interface AdminRouterDeps
  extends
    AdminSettingsDeps,
    AdminUsersDeps,
    AdminCatalogDeps,
    AdminPeriodsDeps,
    AdminReminderPoliciesDeps,
    AdminOpsDeps,
    AdminAiProviderDeps,
    AdminAiPromptDeps {}

export type AdminRouterRecord = AdminSettingsProcedures &
  AdminUsersProcedures &
  AdminCatalogProcedures &
  AdminPeriodsProcedures &
  AdminReminderPoliciesProcedures & {
    aiProvider: AdminAiProviderProcedures;
    aiPrompts: AdminAiPromptProcedures;
    dlqCount: AdminOpsProcedures["dlqCount"];
    actionLog: ActionLogRouterRecord;
    jobs: JobsRouterRecord;
  };

type AdminRouter = TrpcRouterOf<AdminRouterRecord>;

export function createAdminRouter(deps: AdminRouterDeps): AdminRouter {
  return router({
    ...createAdminSettingsProcedures(deps),
    aiProvider: createAdminAiProviderProcedures(deps),
    aiPrompts: createAdminAiPromptProcedures(deps),
    ...createAdminUsersProcedures(deps),
    ...createAdminCatalogProcedures(deps),
    ...createAdminPeriodsProcedures(deps),
    ...createAdminReminderPoliciesProcedures(deps),
    ...createAdminOpsProcedures(deps),
  });
}
