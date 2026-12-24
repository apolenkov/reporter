import { type Role, ROLE_HOME_PATH } from "@weeklyreport/shared";

import { isViewer } from "../../lib/auth/role-predicates";
import {
  ADMIN_ROUTE,
  HEAD_DASHBOARD_ROUTE,
  HEAD_REPORT_ROUTE,
  REPORTS_LATEST_ROUTE,
  REPORTS_ROUTE,
} from "./nav-links/nav-links";

function isReportDetailPath(pathname: string): boolean {
  return /^\/reports\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(
    pathname,
  );
}

// Viewer Status (`/reports/latest`) redirects to `/reports/[id]?source=status`,
// so that page lights Status; a report opened from anywhere else lights History.
// `undefined` = no viewer opinion, so the shared rules below still apply and
// head/lead stay History-active on detail paths.
function viewerActiveLink(
  pathname: string,
  href: string,
  openedFromStatus: boolean,
): boolean | undefined {
  const isStatusReport = openedFromStatus && isReportDetailPath(pathname);
  if (href === REPORTS_LATEST_ROUTE) return pathname === REPORTS_LATEST_ROUTE || isStatusReport;
  if (href === REPORTS_ROUTE && isStatusReport) return false;
  return undefined;
}

// Routes whose highlight does not depend on the reader's role.
function fixedRouteActive(pathname: string, href: string): boolean | undefined {
  if (href === ADMIN_ROUTE) return pathname.startsWith(ADMIN_ROUTE);
  if (href === HEAD_REPORT_ROUTE) return pathname.startsWith(HEAD_REPORT_ROUTE);
  if (href === HEAD_DASHBOARD_ROUTE) return pathname === HEAD_DASHBOARD_ROUTE;
  return undefined;
}

interface ActiveLinkReader {
  readonly role: Role | null;
  readonly openedFromStatus?: boolean;
}

export function isActiveLink(pathname: string, href: string, reader: ActiveLinkReader): boolean {
  const { role, openedFromStatus = false } = reader;
  const fixed = fixedRouteActive(pathname, href);
  if (fixed !== undefined) return fixed;
  const viewerMatch = isViewer(role)
    ? viewerActiveLink(pathname, href, openedFromStatus)
    : undefined;
  if (viewerMatch !== undefined) return viewerMatch;
  if (href === REPORTS_ROUTE) {
    // Exact match (not startsWith) so report subpaths hit the detail-path
    // check, not History. Independent of archive toggle / stray `?tab`.
    return pathname === REPORTS_ROUTE || isReportDetailPath(pathname);
  }
  return pathname.startsWith(href);
}

export const getLogoHref = (role: Role): string => ROLE_HOME_PATH[role];
