import type { AppLocale } from "./config";
import enCommon from "./messages/en/common.json";
import enGuided from "./messages/en/guided.json";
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
import ruCommon from "./messages/ru/common.json";
import ruGuided from "./messages/ru/guided.json";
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
  site: ruSite,
  sitePrint: ruSitePrint,
  siteSlides: ruSiteSlides,
} as const;

export type Messages = typeof ruMessages;

type MessageShape<T> = {
  readonly [Key in keyof T]: T[Key] extends string ? string : MessageShape<T[Key]>;
};

const enMessages: MessageShape<Messages> = {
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
