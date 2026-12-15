import { router } from "../../trpc/trpc.middleware.js";
import { type AdminAiPromptDeps, createAdminAiPromptProcedures } from "./ai-prompts.procedures.js";
import {
  type AdminAiProviderDeps,
  createAdminAiProviderProcedures,
} from "./ai-provider.procedures.js";
import { type AdminCatalogDeps, createAdminCatalogProcedures } from "./catalog.procedures.js";
import { type AdminOpsDeps, createAdminOpsProcedures } from "./ops.procedures.js";
import { type AdminPeriodsDeps, createAdminPeriodsProcedures } from "./periods.procedures.js";
import {
  type AdminReminderPoliciesDeps,
  createAdminReminderPoliciesProcedures,
} from "./reminder-policies.procedures.js";
import {
  type AdminSettingsDeps,
  createAdminSettingsProcedures,
} from "./reopen-requests/settings.procedures.js";
import {
  type AdminUsersDeps,
  createAdminUsersProcedures,
} from "./reopen-requests/users.procedures.js";

export interface AdminRouterDeps
  extends
    AdminSettingsDeps,
    AdminUsersDeps,
    AdminCatalogDeps,
    AdminPeriodsDeps,
    AdminReminderPoliciesDeps,
    AdminOpsDeps,
    AdminAiProviderDeps,
    AdminAiPromptDeps {}

function createAdminRouterImpl(deps: AdminRouterDeps) {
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
export function createAdminRouter(
  ...args: Parameters<typeof createAdminRouterImpl>
): ReturnType<typeof createAdminRouterImpl> {
  return createAdminRouterImpl(...args);
}
