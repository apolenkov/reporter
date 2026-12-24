import type { Role } from "@weeklyreport/shared";

// The report address of one week, not its preview or other child pages.
const LEAD_REPORT_PATH = /^\/reporter\/report(?:\/[^/]+)?$/u;

/** Whether the application header steps back for the lead's week page. */
export function isQuietLeadPage(input: {
  readonly role: Role | undefined;
  readonly pathname: string;
  readonly mode: string | null;
}): boolean {
  return input.role === "lead" && input.mode !== "slides" && LEAD_REPORT_PATH.test(input.pathname);
}
