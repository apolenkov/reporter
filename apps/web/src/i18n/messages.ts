import type { AppLocale } from "./config";
import enAdminAi from "./messages/en/admin-ai.json";
import enAdminCore from "./messages/en/admin-core.json";
import enAdminOps from "./messages/en/admin-ops.json";
import enAdminOrg from "./messages/en/admin-org.json";
import enAdminPeriod from "./messages/en/admin-period.json";
import enCommon from "./messages/en/common.json";
import enGuided from "./messages/en/guided.json";
import enHeadDashboard from "./messages/en/head-dashboard.json";
import enHeadFeedback from "./messages/en/head-feedback.json";
import enHeadReports from "./messages/en/head-reports.json";
import enLeadBoard from "./messages/en/lead-board.json";
import enLeadErrors from "./messages/en/lead-errors.json";
import enLeadHeader from "./messages/en/lead-header.json";
import enLeadOverview from "./messages/en/lead-overview.json";
import enLeadPeriod from "./messages/en/lead-period.json";
import enLeadRecords from "./messages/en/lead-records.json";
import enLeadShell from "./messages/en/lead-shell.json";
import enNav from "./messages/en/nav.json";
import enSite from "./messages/en/site.json";
import enSitePrint from "./messages/en/site-print.json";
import enSiteSlides from "./messages/en/site-slides.json";
import ruAdminAi from "./messages/ru/admin-ai.json";
import ruAdminCore from "./messages/ru/admin-core.json";
import ruAdminOps from "./messages/ru/admin-ops.json";
import ruAdminOrg from "./messages/ru/admin-org.json";
import ruAdminPeriod from "./messages/ru/admin-period.json";
import ruCommon from "./messages/ru/common.json";
import ruGuided from "./messages/ru/guided.json";
import ruHeadDashboard from "./messages/ru/head-dashboard.json";
import ruHeadFeedback from "./messages/ru/head-feedback.json";
import ruHeadReports from "./messages/ru/head-reports.json";
import ruLeadBoard from "./messages/ru/lead-board.json";
import ruLeadErrors from "./messages/ru/lead-errors.json";
import ruLeadHeader from "./messages/ru/lead-header.json";
import ruLeadOverview from "./messages/ru/lead-overview.json";
import ruLeadPeriod from "./messages/ru/lead-period.json";
import ruLeadRecords from "./messages/ru/lead-records.json";
import ruLeadShell from "./messages/ru/lead-shell.json";
import ruNav from "./messages/ru/nav.json";
import ruSite from "./messages/ru/site.json";
import ruSitePrint from "./messages/ru/site-print.json";
import ruSiteSlides from "./messages/ru/site-slides.json";

const ruMessages = {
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
  site: ruSite,
  sitePrint: ruSitePrint,
  siteSlides: ruSiteSlides,
} as const;

export type Messages = typeof ruMessages;

type MessageShape<T> = {
  readonly [Key in keyof T]: T[Key] extends string ? string : MessageShape<T[Key]>;
};

const enMessages: MessageShape<Messages> = {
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
  site: enSite,
  sitePrint: enSitePrint,
  siteSlides: enSiteSlides,
};

export const messagesByLocale: Readonly<Record<AppLocale, Messages>> = {
  ru: ruMessages,
  en: enMessages,
};

export function messagesForLocale(locale: AppLocale): Messages {
  return locale === "ru" ? ruMessages : enMessages;
}
