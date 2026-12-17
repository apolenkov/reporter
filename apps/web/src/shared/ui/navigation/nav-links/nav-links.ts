import type { Role } from "@weeklyreport/shared";
import { ROLE_HOME_PATH } from "@weeklyreport/shared";

export interface NavLink {
  href: string;
  labelKey:
    | "links.report"
    | "links.history"
    | "links.status"
    | "links.dashboard"
    | "links.trends"
    | "links.admin"
    | "links.pdfExports"
    | "links.feedback";
  titleKey?: "titles.history" | "titles.status" | "titles.trends" | "titles.pdfExports";
  // Roles that should SEE this link in nav. Tighter than route-access
  // (head/admin can technically open /reporter/report but should not see it
  // in their nav — lead-prefix routes are personal lead data, head has
  // their own dashboard for the same intent).
  roles: readonly Role[];
  feature?: "productFeedback";
}

export const LEAD_REPORT_ROUTE = ROLE_HOME_PATH.lead;
export const REPORTS_ROUTE = "/reports";
export const ADMIN_ROUTE = ROLE_HOME_PATH.admin;
export const PDF_EXPORTS_ROUTE = "/pdf-exports";
export const REPORTS_LATEST_ROUTE = ROLE_HOME_PATH.viewer;
export const REPORTS_TRENDS_ROUTE = "/reports/trends";
export const HEAD_DASHBOARD_ROUTE = ROLE_HOME_PATH.head;
export const HEAD_REPORT_ROUTE = "/head/report";
const FEEDBACK_ROUTE = "/feedback";
const HISTORY_LABEL_KEY = "links.history" as const;
const HISTORY_TITLE_KEY = "titles.history" as const;

export const NAV_LINKS: readonly NavLink[] = [
  { href: LEAD_REPORT_ROUTE, labelKey: "links.report", roles: ["lead"] },
  // One History page for both active and archived report periods; archived
  // visibility is a local toggle inside the page. The link targets bare
  // `/reports` — the page does not read a `tab` query param.
  {
    href: REPORTS_ROUTE,
    labelKey: HISTORY_LABEL_KEY,
    titleKey: HISTORY_TITLE_KEY,
    roles: ["lead"],
  },
  // Heads use the same published history surface as viewers.
  {
    href: REPORTS_ROUTE,
    labelKey: HISTORY_LABEL_KEY,
    titleKey: HISTORY_TITLE_KEY,
    roles: ["head"],
  },
  // viewer-live-status: the viewer is a status observer of the
  // current period. The entry resolves the Status target (the current editable
  // period, else the latest visible published report) via the static
  // `/reports/latest` route, which redirects to the resolved report.
  {
    href: REPORTS_LATEST_ROUTE,
    labelKey: "links.status",
    titleKey: "titles.status",
    roles: ["viewer"],
  },
  {
    href: REPORTS_ROUTE,
    labelKey: HISTORY_LABEL_KEY,
    titleKey: HISTORY_TITLE_KEY,
    roles: ["viewer"],
  },
  { href: HEAD_DASHBOARD_ROUTE, labelKey: "links.dashboard", roles: ["head"] },
  { href: HEAD_REPORT_ROUTE, labelKey: "links.status", roles: ["head"] },
  // Trends is an any-role analytics surface; without a nav entry the page is
  // unreachable except by URL and no item lights while visiting it.
  {
    href: REPORTS_TRENDS_ROUTE,
    labelKey: "links.trends",
    titleKey: "titles.trends",
    roles: ["lead", "head", "admin", "viewer"],
  },
  // Slides is a mode toggle inside Status/History, not a separate nav
  // destination.
  // admin tab is admin-only. heads have a dashboard, not an admin panel.
  // The /admin/layout.tsx role gate enforces the same on the route.
  { href: ADMIN_ROUTE, labelKey: "links.admin", roles: ["admin"] },
  // DB-backed recovery list for quarantined PDF exports — a head responsibility,
  // so the route is HEAD_ROUTE_ROLES-gated, not trapped inside admin-only UI.
  {
    href: PDF_EXPORTS_ROUTE,
    labelKey: "links.pdfExports",
    titleKey: "titles.pdfExports",
    roles: ["head", "admin"],
  },
  {
    href: FEEDBACK_ROUTE,
    labelKey: "links.feedback",
    roles: ["lead", "head", "admin", "viewer"],
    feature: "productFeedback",
  },
];
