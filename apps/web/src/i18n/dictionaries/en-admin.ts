// The English administration texts, a chunk that only /admin downloads; see ./registry.ts.
import enAdminAi from "../messages/en/admin-ai.json";
import enAdminCore from "../messages/en/admin-core.json";
import enAdminCoreCatalog from "../messages/en/admin-core-catalog.json";
import enAdminCoreMutations from "../messages/en/admin-core-mutations.json";
import enAdminOps from "../messages/en/admin-ops.json";
import enAdminOpsActionLog from "../messages/en/admin-ops-action-log.json";
import enAdminOrg from "../messages/en/admin-org.json";
import enAdminPeriod from "../messages/en/admin-period.json";
import type { MessageShape } from "./en";
import type { AdminMessages } from "./ru-admin";

export const messages: MessageShape<AdminMessages> = {
  adminAi: enAdminAi,
  adminCore: { ...enAdminCore, ...enAdminCoreCatalog, ...enAdminCoreMutations },
  adminOps: { ...enAdminOps, ...enAdminOpsActionLog },
  adminOrg: enAdminOrg,
  adminPeriod: enAdminPeriod,
};
