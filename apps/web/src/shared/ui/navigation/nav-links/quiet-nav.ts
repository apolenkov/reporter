import type { Role } from "@weeklyreport/shared";

import { HEAD_DASHBOARD_ROUTE, HEAD_REPORT_ROUTE } from "./nav-links";

// The report address of one week, not its preview or other child pages.
const LEAD_REPORT_PATH = /^\/reporter\/report(?:\/[^/]+)?$/u;

// One report as the viewer reads it: not the list and not the trends.
const VIEWER_REPORT_PATH = /^\/reports\/(?!(?:trends|latest)$)[^/]+$/u;

/** Whether the application header steps back: the pages that show one week or one dashboard. */
export function isQuietLeadPage(input: {
  readonly role: Role | undefined;
  readonly pathname: string;
  readonly mode: string | null;
}): boolean {
  if (input.role === "head" || input.role === "admin") {
    if (input.pathname === HEAD_DASHBOARD_ROUTE) return true;
    return input.mode !== "slides" && input.pathname.startsWith(`${HEAD_REPORT_ROUTE}/`);
  }
  if (input.role === "viewer") {
    return input.mode !== "slides" && VIEWER_REPORT_PATH.test(input.pathname);
  }
  return input.role === "lead" && input.mode !== "slides" && LEAD_REPORT_PATH.test(input.pathname);
}
