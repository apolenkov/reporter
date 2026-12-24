// The Russian administration texts, a chunk that only /admin downloads; see ./registry.ts.
import ruAdminAi from "../messages/ru/admin-ai.json";
import ruAdminCore from "../messages/ru/admin-core.json";
import ruAdminCoreCatalog from "../messages/ru/admin-core-catalog.json";
import ruAdminCoreMutations from "../messages/ru/admin-core-mutations.json";
import ruAdminOps from "../messages/ru/admin-ops.json";
import ruAdminOpsActionLog from "../messages/ru/admin-ops-action-log.json";
import ruAdminOrg from "../messages/ru/admin-org.json";
import ruAdminPeriod from "../messages/ru/admin-period.json";

export const messages = {
  adminAi: ruAdminAi,
  adminCore: { ...ruAdminCore, ...ruAdminCoreCatalog, ...ruAdminCoreMutations },
  adminOps: { ...ruAdminOps, ...ruAdminOpsActionLog },
  adminOrg: ruAdminOrg,
  adminPeriod: ruAdminPeriod,
} as const;

export type AdminMessages = typeof messages;
