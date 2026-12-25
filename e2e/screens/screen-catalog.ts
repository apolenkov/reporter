import { DEV_LOGIN_EMAIL_BY_ROLE, type Role, ROLE_HOME_PATH } from "@weeklyreport/shared";

import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";

/** Widths every screen is captured at, narrowest first. */
const PHONE_WIDTH_PX = 320;
const LARGE_PHONE_WIDTH_PX = 390;
const TABLET_WIDTH_PX = 768;
const DESKTOP_WIDTH_PX = 1440;

export const SHOT_WIDTHS = [
  PHONE_WIDTH_PX,
  LARGE_PHONE_WIDTH_PX,
  TABLET_WIDTH_PX,
  DESKTOP_WIDTH_PX,
] as const;

/** Themes every screen is captured in; the app reads them from its theme cookie. */
export const SHOT_THEMES = ["light", "dark"] as const;
export type ShotTheme = (typeof SHOT_THEMES)[number];

/** The browser profile a screen opens in; `public` never signs in. */
export type ShotSession = "public" | Role;

/** The app shell is loaded: main has text and no skeleton is still filling. */
const MAIN_READY =
  "Boolean(document.querySelector('[data-testid=nav-identity]')) && Boolean(document.querySelector('main')?.textContent.trim()) && !document.querySelector('main :is(.skeleton, .animate-pulse)')";

/** Screens outside the app shell (sign-in, error, 404) only need their text. */
const BODY_READY =
  "document.body.textContent.trim().length > 40 && !document.querySelector('.skeleton, .animate-pulse')";

type ScreenReady = Readonly<{ fn: string }> | Readonly<{ text: string }>;

/** One screen: an id names its files, a session logs in, a path opens it. */
export interface Screen {
  readonly id: string;
  readonly session: ShotSession;
  readonly path: string;
  readonly ready: ScreenReady;
}

const F = LEAD_FORM_FIXTURE;

/** The 35 product screens; unit tests keep this list at exactly 35. */
export const APP_SCREENS: readonly Screen[] = [
  { id: "sign-in", session: "public", path: "/", ready: { fn: BODY_READY } },
  { id: "auth-error", session: "public", path: "/auth/error", ready: { fn: BODY_READY } },
  // The proxy sends anonymous visitors to sign-in, so a 404 only shows to a role.
  { id: "not-found", session: "viewer", path: "/no-such-page", ready: { fn: BODY_READY } },
  {
    id: "lead-week",
    session: "lead",
    path: `/reporter/report/${F.reportId}`,
    ready: { fn: MAIN_READY },
  },
  {
    id: "lead-week-slides",
    session: "lead",
    path: `/reporter/report/${F.reportId}?mode=slides`,
    ready: { fn: BODY_READY },
  },
  {
    id: "lead-week-preview",
    session: "lead",
    path: `/reporter/report/${F.reportId}/preview`,
    ready: { fn: BODY_READY },
  },
  {
    id: "lead-week-past",
    session: "lead",
    path: `/reporter/report/${F.previousReportId}`,
    ready: { fn: MAIN_READY },
  },
  {
    id: "lead-week-future",
    session: "lead",
    path: `/reporter/report/${F.futureReportId}`,
    ready: { fn: MAIN_READY },
  },
  { id: "lead-history", session: "lead", path: "/reports", ready: { fn: MAIN_READY } },
  { id: "lead-trends", session: "lead", path: "/reports/trends", ready: { fn: MAIN_READY } },
  { id: "head-dashboard", session: "head", path: "/head/dashboard", ready: { fn: MAIN_READY } },
  {
    id: "head-dashboard-queue",
    session: "head",
    path: "/head/dashboard?queue=pending",
    ready: { fn: MAIN_READY },
  },
  {
    id: "head-dashboard-risks",
    session: "head",
    path: "/head/dashboard?risks=1",
    ready: { fn: MAIN_READY },
  },
  { id: "head-status", session: "head", path: "/head/report", ready: { fn: MAIN_READY } },
  {
    id: "head-status-slides",
    session: "head",
    path: `/head/report/${F.reportId}?mode=slides`,
    ready: { fn: BODY_READY },
  },
  {
    id: "head-report-published",
    session: "head",
    path: `/head/report/${F.previousReportId}`,
    ready: { fn: MAIN_READY },
  },
  { id: "head-history", session: "head", path: "/reports", ready: { fn: MAIN_READY } },
  { id: "head-pdf-exports", session: "head", path: "/pdf-exports", ready: { fn: MAIN_READY } },
  { id: "viewer-status", session: "viewer", path: "/reports/latest", ready: { fn: MAIN_READY } },
  {
    id: "viewer-report",
    session: "viewer",
    path: `/reports/${F.previousReportId}`,
    ready: { fn: MAIN_READY },
  },
  { id: "viewer-history", session: "viewer", path: "/reports", ready: { fn: MAIN_READY } },
  { id: "viewer-trends", session: "viewer", path: "/reports/trends", ready: { fn: MAIN_READY } },
  { id: "admin-home", session: "admin", path: "/admin", ready: { fn: MAIN_READY } },
  { id: "admin-users", session: "admin", path: "/admin?tab=users", ready: { fn: MAIN_READY } },
  { id: "admin-groups", session: "admin", path: "/admin?tab=groups", ready: { fn: MAIN_READY } },
  {
    id: "admin-products",
    session: "admin",
    path: "/admin?tab=products",
    ready: { fn: MAIN_READY },
  },
  {
    id: "admin-activities",
    session: "admin",
    path: "/admin?tab=activities",
    ready: { fn: MAIN_READY },
  },
  { id: "admin-periods", session: "admin", path: "/admin?tab=periods", ready: { fn: MAIN_READY } },
  {
    id: "admin-reminders",
    session: "admin",
    path: "/admin?tab=reminders",
    ready: { fn: MAIN_READY },
  },
  { id: "admin-reopen", session: "admin", path: "/admin?tab=reopen", ready: { fn: MAIN_READY } },
  { id: "admin-jobs", session: "admin", path: "/admin?tab=jobs", ready: { fn: MAIN_READY } },
  { id: "admin-actions", session: "admin", path: "/admin?tab=actions", ready: { fn: MAIN_READY } },
  { id: "admin-ai", session: "admin", path: "/admin?tab=ai", ready: { fn: MAIN_READY } },
  {
    id: "admin-settings",
    session: "admin",
    path: "/admin?tab=settings",
    ready: { fn: MAIN_READY },
  },
  { id: "admin-pdf-exports", session: "admin", path: "/pdf-exports", ready: { fn: MAIN_READY } },
];

/**
 * The guided empty state of each role on an installation without a group,
 * people, products or a period; the wait text names the guide it must show.
 */
export const EMPTY_SCREENS: readonly Screen[] = [
  {
    id: "lead-empty",
    session: "lead",
    path: ROLE_HOME_PATH.lead,
    ready: { text: "No open period" },
  },
  {
    id: "head-empty",
    session: "head",
    path: ROLE_HOME_PATH.head,
    ready: { text: "No open period" },
  },
  {
    id: "admin-empty",
    session: "admin",
    path: ROLE_HOME_PATH.admin,
    ready: { text: "First launch" },
  },
  {
    id: "viewer-empty",
    session: "viewer",
    path: ROLE_HOME_PATH.viewer,
    ready: { text: "No summary report yet" },
  },
];

export const SHOT_SCOPE = "SHOT_SCOPE" as const;
export type ShotScope = "screens" | "empty";

/** Screens of the chosen phase; `screens` needs the seeded stand, `empty` an empty database. */
export function parseShotScope(raw: string | undefined): ShotScope {
  if (raw === undefined || raw === "" || raw === "screens") return "screens";
  if (raw === "empty") return "empty";
  throw new Error(`[shot-scope] SHOT_SCOPE must be screens or empty: ${raw}`);
}

export function screensFor(scope: ShotScope): readonly Screen[] {
  return scope === "empty" ? EMPTY_SCREENS : APP_SCREENS;
}

export function sessionsFor(screens: readonly Screen[]): readonly ShotSession[] {
  return [...new Set(screens.map((screen) => screen.session))];
}

export const SHOTS_DIR_ENV = "SHOTS_DIR" as const;

/** The output folder comes from the environment only: no silent writes into the tree. */
export function shotsDirectory(raw: string | undefined): string {
  if (raw === undefined || raw === "") {
    throw new Error(`[shots-dir] ${SHOTS_DIR_ENV} must name an absolute output directory`);
  }
  if (!raw.startsWith("/")) {
    throw new Error(`[shots-dir] ${SHOTS_DIR_ENV} must be an absolute path: ${raw}`);
  }
  return raw.length > 1 && raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function shotFile(screen: Screen, width: number, theme: ShotTheme): string {
  return `${screen.id}-${String(width)}-${theme}.png`;
}

export function shotUrl(base: string, path: string): string {
  return new URL(path, base).href;
}

/** The dev-login address of a role, the same link the sign-in page carries. */
export function devLoginPath(session: Exclude<ShotSession, "public">): string {
  const email = encodeURIComponent(DEV_LOGIN_EMAIL_BY_ROLE[session]);
  return `/auth/dev-login?role=${session}&email=${email}`;
}

/**
 * The address prefix a logged-in session ends under after dev-login: its home
 * or a child of it. The viewer's status home (`/reports/latest`) redirects to
 * the concrete report (`/reports/<id>`), so the viewer waits one level up.
 */
export function landingPath(session: Exclude<ShotSession, "public">): string {
  if (session === "viewer") return "/reports/";
  return `${ROLE_HOME_PATH[session]}/`;
}

/** The screenshots one session writes: its screens at every width in every theme. */
export function sessionShotCount(screens: readonly Screen[]): number {
  return screens.length * SHOT_WIDTHS.length * SHOT_THEMES.length;
}

/** Every screenshot a scope will write; the run asserts this exact count. */
export function expectedShotCount(screens: readonly Screen[]): number {
  return sessionShotCount(screens);
}
