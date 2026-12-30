import {
  type AppLocale,
  DEV_LOGIN_EMAIL_BY_ROLE,
  type Role,
  ROLE_HOME_PATH,
} from "@weeklyreport/shared";

import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";

/** Widths every screen is captured at, narrowest first. */
const PHONE_WIDTH_PX = 320;
const RESHOOT_PHONE_WIDTH_PX = 360;
const LARGE_PHONE_WIDTH_PX = 390;
const TABLET_WIDTH_PX = 768;
const DESKTOP_WIDTH_PX = 1440;

export const SHOT_WIDTHS = [
  PHONE_WIDTH_PX,
  LARGE_PHONE_WIDTH_PX,
  TABLET_WIDTH_PX,
  DESKTOP_WIDTH_PX,
] as const;

// A targeted phone check must not add a fifth width to every full run.
const RESHOOT_WIDTHS = [...SHOT_WIDTHS, RESHOOT_PHONE_WIDTH_PX].toSorted((a, b) => a - b);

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

type ScreenReady =
  Readonly<{ fn: string }> | Readonly<{ text: Readonly<Record<AppLocale, string>> }>;

/** One screen: an id names its files, a session logs in, a path opens it. */
export interface Screen {
  readonly id: string;
  readonly session: ShotSession;
  readonly path: string;
  readonly ready: ScreenReady;
}

const F = LEAD_FORM_FIXTURE;

/** Product screens covered by the capture matrix. */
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
  // The entry address replaces itself with the week's one; shoot only after that.
  {
    id: "head-status",
    session: "head",
    path: "/head/report",
    ready: { fn: `location.pathname.startsWith("/head/report/") && ${MAIN_READY}` },
  },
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
    id: "head-empty",
    session: "head",
    path: ROLE_HOME_PATH.head,
    ready: { text: { en: "No open week", ru: "Нет открытой недели" } },
  },
  {
    id: "admin-empty",
    session: "admin",
    path: ROLE_HOME_PATH.admin,
    ready: { text: { en: "First launch", ru: "Первый запуск" } },
  },
  {
    id: "viewer-empty",
    session: "viewer",
    path: ROLE_HOME_PATH.viewer,
    ready: { text: { en: "No summary report yet", ru: "Сводного отчёта пока нет" } },
  },
  // Last on purpose: a Reporter's sign-in opens a period, which the others must not see.
  // So the Reporter sees that fresh week, with no products and no records.
  {
    id: "lead-empty",
    session: "lead",
    path: ROLE_HOME_PATH.lead,
    ready: {
      text: {
        en: "No report objects are assigned to you yet",
        ru: "Вам пока не назначены объекты отчёта",
      },
    },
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

/** The themes and widths one run shoots; a part keeps a long matrix inside a time limit. */
export interface ShotPart {
  readonly themes: readonly ShotTheme[];
  readonly widths: readonly number[];
}

const FULL_PART: ShotPart = { themes: SHOT_THEMES, widths: SHOT_WIDTHS };

export const SHOT_THEME_ENV = "SHOT_THEME" as const;
export const SHOT_WIDTHS_ENV = "SHOT_WIDTHS" as const;

/** A comma list taken from `allowed`; unset means all of it, anything else fails closed. */
function parseSubset<Value extends string | number>(
  name: string,
  raw: string | undefined,
  allowed: readonly Value[],
): readonly Value[] {
  if (raw === undefined || raw === "") return allowed;
  const parts = raw.split(",");
  const picked = allowed.filter((value) => parts.includes(String(value)));
  if (picked.length !== parts.length) {
    throw new Error(
      `[shot-part] ${name} must list distinct values of ${allowed.join(",")}: ${raw}`,
    );
  }
  return picked;
}

export function parseShotPart(theme: string | undefined, widths: string | undefined): ShotPart {
  return {
    themes: parseSubset<ShotTheme>(SHOT_THEME_ENV, theme, SHOT_THEMES),
    widths: widths ? parseSubset<number>(SHOT_WIDTHS_ENV, widths, RESHOOT_WIDTHS) : SHOT_WIDTHS,
  };
}

export const SHOT_SCREENS_ENV = "SHOT_SCREENS" as const;

/** A comma list of screen ids to shoot again; unset keeps all, in catalog order either way. */
export function parseShotScreens(
  raw: string | undefined,
  screens: readonly Screen[],
): readonly Screen[] {
  if (raw === undefined || raw === "") return screens;
  const ids = parseSubset<string>(
    SHOT_SCREENS_ENV,
    raw,
    screens.map((screen) => screen.id),
  );
  return screens.filter((screen) => ids.includes(screen.id));
}

export const SHOT_AXE_ENV = "SHOT_AXE" as const;
export type AxeMode = "strict" | "record";

/** `record` is for shooting an old build: violations go to a file instead of failing. */
export function parseAxeMode(raw: string | undefined): AxeMode {
  if (raw === undefined || raw === "" || raw === "strict") return "strict";
  if (raw === "record") return "record";
  throw new Error(`[shot-axe] SHOT_AXE must be strict or record: ${raw}`);
}

/** Tells a violation report of the shared axe check from any other failure. */
export function isAxeViolation(error: unknown, label: string): error is Error {
  return error instanceof Error && error.message.startsWith(`${label}: axe-core violations:`);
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

/** Every screenshot a run will write for these screens; the run asserts this exact count. */
export function expectedShotCount(screens: readonly Screen[], part: ShotPart = FULL_PART): number {
  return screens.length * part.widths.length * part.themes.length;
}

export const SHOT_LOCALE_ENV = "SHOT_LOCALE" as const;

/** The frames are accepted in Russian; `en` is for spot checks of the English wording. */
export function parseShotLocale(raw: string | undefined): AppLocale {
  if (raw === undefined || raw === "" || raw === "ru") return "ru";
  if (raw === "en") return "en";
  throw new Error(`[shot-locale] SHOT_LOCALE must be ru or en: ${raw}`);
}
