import type { Role } from "@weeklyreport/shared";

import { HEAD_DASHBOARD_ROUTE, HEAD_REPORT_ROUTE } from "./nav-links";

// The report address of one week, not its preview or other child pages.
const LEAD_REPORT_PATH = /^\/reporter\/report(?:\/[^/]+)?$/u;

// One report as the viewer reads it: not the list and not the trends.
const VIEWER_REPORT_PATH = /^\/reports\/(?!(?:trends|latest)$)[^/]+$/u;

interface QuietPageInput {
  readonly role: Role | undefined;
  readonly pathname: string;
  readonly mode: string | null;
}

function isQuietHeadPage({ pathname, mode }: QuietPageInput): boolean {
  if (pathname === HEAD_DASHBOARD_ROUTE) return true;
  return mode !== "slides" && pathname.startsWith(`${HEAD_REPORT_ROUTE}/`);
}

/** Whether the application header steps back: the pages that show one week or one dashboard. */
export function isQuietLeadPage(input: QuietPageInput): boolean {
  if (input.role === "head" || input.role === "admin") return isQuietHeadPage(input);
  if (input.mode === "slides") return false;
  if (input.role === "viewer") return VIEWER_REPORT_PATH.test(input.pathname);
  return input.role === "lead" && LEAD_REPORT_PATH.test(input.pathname);
}
