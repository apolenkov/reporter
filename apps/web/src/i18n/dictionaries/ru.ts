// The Russian dictionary as one chunk; see ./registry.ts.
import ruAdminAi from "../messages/ru/admin-ai.json";
import ruAdminCore from "../messages/ru/admin-core.json";
import ruAdminCoreCatalog from "../messages/ru/admin-core-catalog.json";
import ruAdminCoreMutations from "../messages/ru/admin-core-mutations.json";
import ruAdminOps from "../messages/ru/admin-ops.json";
import ruAdminOpsActionLog from "../messages/ru/admin-ops-action-log.json";
import ruAdminOrg from "../messages/ru/admin-org.json";
import ruAdminPeriod from "../messages/ru/admin-period.json";
import ruCommon from "../messages/ru/common.json";
import ruCrash from "../messages/ru/crash.json";
import ruErrors from "../messages/ru/errors.json";
import ruGuided from "../messages/ru/guided.json";
import ruHeadDashboard from "../messages/ru/head-dashboard.json";
import ruHeadFeedback from "../messages/ru/head-feedback.json";
import ruHeadReports from "../messages/ru/head-reports.json";
import ruKeyboard from "../messages/ru/keyboard.json";
import ruLeadBoard from "../messages/ru/lead-board.json";
import ruLeadErrors from "../messages/ru/lead-errors.json";
import ruLeadErrorsOverview from "../messages/ru/lead-errors-overview.json";
import ruLeadHeader from "../messages/ru/lead-header.json";
import ruLeadHeaderWeek from "../messages/ru/lead-header-week.json";
import ruLeadOverview from "../messages/ru/lead-overview.json";
import ruLeadOverviewEditor from "../messages/ru/lead-overview-editor.json";
import ruLeadPeriod from "../messages/ru/lead-period.json";
import ruLeadPeriodDraft from "../messages/ru/lead-period-draft.json";
import ruLeadRecords from "../messages/ru/lead-records.json";
import ruLeadRecordsReview from "../messages/ru/lead-records-review.json";
import ruLeadShell from "../messages/ru/lead-shell.json";
import ruNav from "../messages/ru/nav.json";
import ruServerErrors from "../messages/ru/server-errors.json";
import ruSite from "../messages/ru/site.json";
import ruSitePrint from "../messages/ru/site-print.json";
import ruSiteSlides from "../messages/ru/site-slides.json";

export const messages = {
  adminAi: ruAdminAi,
  adminCore: { ...ruAdminCore, ...ruAdminCoreCatalog, ...ruAdminCoreMutations },
  adminOps: { ...ruAdminOps, ...ruAdminOpsActionLog },
  adminOrg: ruAdminOrg,
  adminPeriod: ruAdminPeriod,
  common: ruCommon,
  guided: ruGuided,
  leadBoard: ruLeadBoard,
  nav: ruNav,
  serverErrors: ruServerErrors,
  leadHeader: { ...ruLeadHeader, ...ruLeadHeaderWeek },
  leadOverview: { ...ruLeadOverview, ...ruLeadOverviewEditor },
  leadRecords: { ...ruLeadRecords, ...ruLeadRecordsReview },
  leadErrors: { ...ruLeadErrors, ...ruLeadErrorsOverview },
  leadPeriod: { ...ruLeadPeriod, ...ruLeadPeriodDraft },
  leadShell: ruLeadShell,
  headDashboard: ruHeadDashboard,
  headReports: ruHeadReports,
  headFeedback: ruHeadFeedback,
  keyboard: ruKeyboard,
  site: { ...ruSite, errors: { ...ruErrors, ...ruCrash } },
  sitePrint: ruSitePrint,
  siteSlides: ruSiteSlides,
} as const;

export type Messages = typeof messages;
