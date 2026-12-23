// The English dictionary as one chunk; see ./registry.ts.
import enAdminAi from "../messages/en/admin-ai.json";
import enAdminCore from "../messages/en/admin-core.json";
import enAdminOps from "../messages/en/admin-ops.json";
import enAdminOrg from "../messages/en/admin-org.json";
import enAdminPeriod from "../messages/en/admin-period.json";
import enCommon from "../messages/en/common.json";
import enCrash from "../messages/en/crash.json";
import enErrors from "../messages/en/errors.json";
import enGuided from "../messages/en/guided.json";
import enHeadDashboard from "../messages/en/head-dashboard.json";
import enHeadFeedback from "../messages/en/head-feedback.json";
import enHeadReports from "../messages/en/head-reports.json";
import enLeadBoard from "../messages/en/lead-board.json";
import enLeadErrors from "../messages/en/lead-errors.json";
import enLeadHeader from "../messages/en/lead-header.json";
import enLeadOverview from "../messages/en/lead-overview.json";
import enLeadPeriod from "../messages/en/lead-period.json";
import enLeadRecords from "../messages/en/lead-records.json";
import enLeadShell from "../messages/en/lead-shell.json";
import enNav from "../messages/en/nav.json";
import enSite from "../messages/en/site.json";
import enSitePrint from "../messages/en/site-print.json";
import enSiteSlides from "../messages/en/site-slides.json";
import type { Messages } from "./ru";

type MessageShape<T> = {
  readonly [Key in keyof T]: T[Key] extends string ? string : MessageShape<T[Key]>;
};

export const messages: MessageShape<Messages> = {
  adminAi: enAdminAi,
  adminCore: enAdminCore,
  adminOps: enAdminOps,
  adminOrg: enAdminOrg,
  adminPeriod: enAdminPeriod,
  common: enCommon,
  guided: enGuided,
  leadBoard: enLeadBoard,
  nav: enNav,
  leadHeader: enLeadHeader,
  leadOverview: enLeadOverview,
  leadRecords: enLeadRecords,
  leadErrors: enLeadErrors,
  leadPeriod: enLeadPeriod,
  leadShell: enLeadShell,
  headDashboard: enHeadDashboard,
  headReports: enHeadReports,
  headFeedback: enHeadFeedback,
  site: { ...enSite, errors: { ...enErrors, ...enCrash } },
  sitePrint: enSitePrint,
  siteSlides: enSiteSlides,
};
