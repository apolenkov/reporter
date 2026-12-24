import type { Role } from "@weeklyreport/shared";

import { HEAD_DASHBOARD_ROUTE } from "./nav-links";

// The report address of one week, not its preview or other child pages.
const LEAD_REPORT_PATH = /^\/reporter\/report(?:\/[^/]+)?$/u;

/** Whether the application header steps back: the lead's week page and the head dashboard. */
export function isQuietLeadPage(input: {
  readonly role: Role | undefined;
  readonly pathname: string;
  readonly mode: string | null;
}): boolean {
  if (input.role === "head" || input.role === "admin") {
    return input.pathname === HEAD_DASHBOARD_ROUTE;
  }
  return input.role === "lead" && input.mode !== "slides" && LEAD_REPORT_PATH.test(input.pathname);
}
