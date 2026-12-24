// The English dictionary as one chunk; see ./registry.ts.
import enAdminAi from "../messages/en/admin-ai.json";
import enAdminCore from "../messages/en/admin-core.json";
import enAdminCoreCatalog from "../messages/en/admin-core-catalog.json";
import enAdminCoreMutations from "../messages/en/admin-core-mutations.json";
import enAdminOps from "../messages/en/admin-ops.json";
import enAdminOpsActionLog from "../messages/en/admin-ops-action-log.json";
import enAdminOrg from "../messages/en/admin-org.json";
import enAdminPeriod from "../messages/en/admin-period.json";
import enCommon from "../messages/en/common.json";
import enCrash from "../messages/en/crash.json";
import enErrors from "../messages/en/errors.json";
import enGuided from "../messages/en/guided.json";
import enHeadDashboard from "../messages/en/head-dashboard.json";
import enHeadFeedback from "../messages/en/head-feedback.json";
import enHeadReports from "../messages/en/head-reports.json";
import enKeyboard from "../messages/en/keyboard.json";
import enLeadBoard from "../messages/en/lead-board.json";
import enLeadErrors from "../messages/en/lead-errors.json";
import enLeadErrorsOverview from "../messages/en/lead-errors-overview.json";
import enLeadHeader from "../messages/en/lead-header.json";
import enLeadHeaderWeek from "../messages/en/lead-header-week.json";
import enLeadOverview from "../messages/en/lead-overview.json";
import enLeadOverviewEditor from "../messages/en/lead-overview-editor.json";
import enLeadPeriod from "../messages/en/lead-period.json";
import enLeadPeriodDraft from "../messages/en/lead-period-draft.json";
import enLeadRecords from "../messages/en/lead-records.json";
import enLeadRecordsReview from "../messages/en/lead-records-review.json";
import enLeadShell from "../messages/en/lead-shell.json";
import enNav from "../messages/en/nav.json";
import enServerErrors from "../messages/en/server-errors.json";
import enSite from "../messages/en/site.json";
import enSitePrint from "../messages/en/site-print.json";
import enSiteSlides from "../messages/en/site-slides.json";
import type { Messages } from "./ru";

type MessageShape<T> = {
  readonly [Key in keyof T]: T[Key] extends string ? string : MessageShape<T[Key]>;
};

export const messages: MessageShape<Messages> = {
  adminAi: enAdminAi,
  adminCore: { ...enAdminCore, ...enAdminCoreCatalog, ...enAdminCoreMutations },
  adminOps: { ...enAdminOps, ...enAdminOpsActionLog },
  adminOrg: enAdminOrg,
  adminPeriod: enAdminPeriod,
  common: enCommon,
  guided: enGuided,
  leadBoard: enLeadBoard,
  nav: enNav,
  serverErrors: enServerErrors,
  leadHeader: { ...enLeadHeader, ...enLeadHeaderWeek },
  leadOverview: { ...enLeadOverview, ...enLeadOverviewEditor },
  leadRecords: { ...enLeadRecords, ...enLeadRecordsReview },
  leadErrors: { ...enLeadErrors, ...enLeadErrorsOverview },
  leadPeriod: { ...enLeadPeriod, ...enLeadPeriodDraft },
  leadShell: enLeadShell,
  headDashboard: enHeadDashboard,
  headReports: enHeadReports,
  headFeedback: enHeadFeedback,
  keyboard: enKeyboard,
  site: { ...enSite, errors: { ...enErrors, ...enCrash } },
  sitePrint: enSitePrint,
  siteSlides: enSiteSlides,
};
