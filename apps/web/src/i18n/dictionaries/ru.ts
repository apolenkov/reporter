// The Russian dictionary as one chunk; see ./registry.ts.
import ruAdminAi from "../messages/ru/admin-ai.json";
import ruAdminCore from "../messages/ru/admin-core.json";
import ruAdminOps from "../messages/ru/admin-ops.json";
import ruAdminOrg from "../messages/ru/admin-org.json";
import ruAdminPeriod from "../messages/ru/admin-period.json";
import ruCommon from "../messages/ru/common.json";
import ruCrash from "../messages/ru/crash.json";
import ruErrors from "../messages/ru/errors.json";
import ruGuided from "../messages/ru/guided.json";
import ruHeadDashboard from "../messages/ru/head-dashboard.json";
import ruHeadFeedback from "../messages/ru/head-feedback.json";
import ruHeadReports from "../messages/ru/head-reports.json";
import ruLeadBoard from "../messages/ru/lead-board.json";
import ruLeadErrors from "../messages/ru/lead-errors.json";
import ruLeadHeader from "../messages/ru/lead-header.json";
import ruLeadOverview from "../messages/ru/lead-overview.json";
import ruLeadPeriod from "../messages/ru/lead-period.json";
import ruLeadRecords from "../messages/ru/lead-records.json";
import ruLeadShell from "../messages/ru/lead-shell.json";
import ruNav from "../messages/ru/nav.json";
import ruSite from "../messages/ru/site.json";
import ruSitePrint from "../messages/ru/site-print.json";
import ruSiteSlides from "../messages/ru/site-slides.json";

export const messages = {
  adminAi: ruAdminAi,
  adminCore: ruAdminCore,
  adminOps: ruAdminOps,
  adminOrg: ruAdminOrg,
  adminPeriod: ruAdminPeriod,
  common: ruCommon,
  guided: ruGuided,
  leadBoard: ruLeadBoard,
  nav: ruNav,
  leadHeader: ruLeadHeader,
  leadOverview: ruLeadOverview,
  leadRecords: ruLeadRecords,
  leadErrors: ruLeadErrors,
  leadPeriod: ruLeadPeriod,
  leadShell: ruLeadShell,
  headDashboard: ruHeadDashboard,
  headReports: ruHeadReports,
  headFeedback: ruHeadFeedback,
  site: { ...ruSite, errors: { ...ruErrors, ...ruCrash } },
  sitePrint: ruSitePrint,
  siteSlides: ruSiteSlides,
} as const;

export type Messages = typeof messages;
