// Refresh and keyboard: the stale-data notice on a failed refresh, the cumulative
// layout shift of the six main screens, their shots and axe at 375/1440, and
// the keyboard pass over every main screen (Tab order, painted focus ring,
// axe in both themes).
import assert from "node:assert/strict";

import type { Role } from "@weeklyreport/shared";

import { LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";
import type { ShotBrowser } from "./browser-runner.js";
import {
  auditA11y,
  bodyText,
  type FocusStop,
  focusStop,
  horizontalOverflow,
  measureCls,
} from "./criteria-measure.js";
import {
  evalIn,
  LABELS,
  openAt,
  type Results,
  setTheme,
  shoot,
  waitFn,
} from "./criteria-support.js";
import { SHOT_THEMES, type ShotTheme } from "./screen-catalog.js";

const CLS_LIMIT = 0.1;
const CLS_SETTLE_MS = 1500;
const MOBILE = 375;
const FULL_HD = 1440;
const CLS_WIDTHS = [MOBILE, FULL_HD] as const;
const MIN_TEXT_CHARS = 40;
const HEAD_REPORT = `/head/report/${LEAD_FORM_FIXTURE.reportId}`;
const STALE_HALF = LABELS.stale.data.replaceAll("{moment}", "").trimEnd();
const TAB_STOPS_MIN = 6;

interface MainScreen {
  readonly id: string;
  readonly role: Role;
  readonly path: string;
}

const MAIN_SCREENS: readonly MainScreen[] = [
  { id: "lead-report", role: "lead", path: `/reporter/report/${LEAD_FORM_FIXTURE.reportId}` },
  { id: "head-dashboard", role: "head", path: "/head/dashboard" },
  { id: "summary-report", role: "viewer", path: "/reports/latest" },
  { id: "history", role: "head", path: "/reports" },
  { id: "trends", role: "head", path: "/reports/trends" },
  { id: "admin", role: "admin", path: "/admin" },
];

const FOCUS_SCRIPT = `(() => {
  window.dispatchEvent(new Event('focus'));
  document.dispatchEvent(new Event('visibilitychange'));
  return true;
})()`;

const NOTICE_TEXT_SCRIPT =
  "document.querySelector('[data-testid=stale-data-notice]')?.textContent ?? ''";

const NOTICE_RETRY_SCRIPT = `Boolean(document.querySelector('[data-testid=stale-data-notice] button')?.textContent?.includes(${JSON.stringify(LABELS.stale.retry)}))`;

/** Drops the network and pokes the refetch triggers, as refocus does for a user. */
async function breakRefresh(browser: ShotBrowser): Promise<void> {
  await browser.run(["set", "offline", "on"]);
  await evalIn(browser, FOCUS_SCRIPT);
  await waitFn(
    browser,
    "Boolean(document.querySelector('[data-testid=stale-data-notice]'))",
    "stale-data notice",
  );
}

/** after a failed refresh the screen keeps its data, says when it is from and offers retry. */
export async function checkStaleNotice(
  browser: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check("refresh", "stale-notice", async () => {
    await openAt(browser, HEAD_REPORT, FULL_HD);
    await breakRefresh(browser);
    const text = await evalIn<string>(browser, NOTICE_TEXT_SCRIPT);
    const hasRetry = await evalIn<boolean>(browser, NOTICE_RETRY_SCRIPT);
    const hasMoment = text.includes(STALE_HALF) && /\d{1,2}:\d{2}/u.test(text);
    const file = await shoot(browser, directory, "refresh-stale-notice-1440");
    await browser.run(["set", "offline", "off"]);
    results.row({
      area: "refresh",
      criterion: "stale-notice",
      shots: [file],
      measured: { text, hasMoment, hasRetry },
      pass: hasMoment && hasRetry,
    });
    return [file];
  });
}

/** CLS of the six main screens at 375 and 1440 through a buffered PerformanceObserver. */
export async function checkLayoutShift(
  sessions: Readonly<Record<Role, ShotBrowser>>,
  results: Results,
): Promise<void> {
  for (const screen of MAIN_SCREENS) {
    await results.check("refresh", "layout-shift", async () => {
      const browser = sessions[screen.role];
      assert(browser, `No ${screen.role} session`);
      const measured: Record<string, number> = {};
      for (const width of CLS_WIDTHS) {
        await openAt(browser, screen.path, width);
        const cls = await measureCls(browser, CLS_SETTLE_MS);
        measured[`${String(width)}px`] = cls.score;
        assert(
          cls.score <= CLS_LIMIT,
          `${screen.id} at ${String(width)}px: CLS ${String(cls.score)} > ${String(CLS_LIMIT)}`,
        );
      }
      results.row({
        area: "refresh",
        criterion: "layout-shift",
        shots: [],
        measured: { screen: screen.id, ...measured },
        pass: true,
      });
      return [];
    });
  }
}

interface ShootContext {
  readonly browser: ShotBrowser;
  readonly directory: string;
  readonly screen: MainScreen;
  readonly audit: Record<string, number>;
}

/** One screen at one width and theme: content probe on light, always a shot. */
async function shootScreenTheme(
  context: ShootContext,
  width: number,
  theme: ShotTheme,
): Promise<string> {
  const { browser, directory, screen, audit } = context;
  await setTheme(browser, theme);
  await openAt(browser, screen.path, width);
  if (theme === "light") {
    audit[`${String(width)}px`] = (await auditA11y(browser)).violations;
    const overflow = await horizontalOverflow(browser);
    assert(overflow === null, `${screen.id} scrolls sideways at ${String(width)}px`);
    const text = await bodyText(browser);
    assert(text.length > MIN_TEXT_CHARS, `${screen.id} has no content at ${String(width)}px`);
  }
  return shoot(browser, directory, `refresh-accessibility-${screen.id}-${String(width)}-${theme}`);
}

/** shots and axe of the six main screens at 375 and 1440 in both themes. */
export async function checkMainScreensShots(
  sessions: Readonly<Record<Role, ShotBrowser>>,
  results: Results,
  directory: string,
): Promise<void> {
  for (const screen of MAIN_SCREENS) {
    await results.check("refresh", "accessibility", async () => {
      const browser = sessions[screen.role];
      assert(browser, `No ${screen.role} session`);
      const shots: string[] = [];
      const context: ShootContext = { browser, directory, screen, audit: {} };
      for (const width of CLS_WIDTHS) {
        for (const theme of SHOT_THEMES as readonly ShotTheme[]) {
          shots.push(await shootScreenTheme(context, width, theme));
        }
      }
      await setTheme(browser, "light");
      const failed = Object.values(context.audit).filter((count) => count > 0);
      results.row({
        area: "refresh",
        criterion: "accessibility",
        shots,
        measured: { screen: screen.id, axeViolations: context.audit },
        pass: failed.length === 0,
      });
      return shots;
    });
  }
}

const TAB_STOPS_LIMIT = 18;

interface KeyboardPassContext {
  readonly browser: ShotBrowser;
  readonly screen: MainScreen;
  readonly directory: string;
}

/** Presses Tab until two stops land on the body, at most TAB_STOPS_LIMIT stops. */
async function tabChain(browser: ShotBrowser): Promise<FocusStop[]> {
  const stops: FocusStop[] = [];
  let misses = 0;
  while (misses < 2 && stops.length < TAB_STOPS_LIMIT) {
    await browser.run(["press", "Tab"]);
    const stop = await focusStop(browser);
    if (stop === null) misses += 1;
    else stops.push(stop);
  }
  return stops;
}

function stopsPass(stops: readonly FocusStop[]): boolean {
  return stops.length >= TAB_STOPS_MIN && stops.every((stop) => stop.ring && stop.focusVisible);
}

/** One screen in one theme: the Tab chain, the axe count and a shot of the ring. */
async function keyboardThemePass(
  context: KeyboardPassContext,
  theme: ShotTheme,
): Promise<{ stops: FocusStop[]; axe: number; shot?: string }> {
  const { browser, screen, directory } = context;
  await setTheme(browser, theme);
  await openAt(browser, screen.path, FULL_HD);
  const stops = await tabChain(browser);
  const axe = (await auditA11y(browser)).violations;
  if (theme !== "light") return { stops, axe };
  const shot = await shoot(browser, directory, `refresh-keyboard-${screen.id}-focused`);
  return { stops, axe, shot };
}

/** Tab order with a painted focus ring and axe in both themes on each main screen. */
export async function checkKeyboardPass(
  sessions: Readonly<Record<Role, ShotBrowser>>,
  results: Results,
  directory: string,
): Promise<void> {
  for (const screen of MAIN_SCREENS) {
    await results.check("refresh", "keyboard-focus", async () => {
      const browser = sessions[screen.role];
      assert(browser, `No ${screen.role} session`);
      const context: KeyboardPassContext = { browser, screen, directory };
      const measured: Record<string, unknown> = { screen: screen.id };
      const shots: string[] = [];
      let pass = true;
      for (const theme of SHOT_THEMES as readonly ShotTheme[]) {
        const seen = await keyboardThemePass(context, theme);
        if (seen.shot) shots.push(seen.shot);
        measured[`axe-${theme}`] = seen.axe;
        measured[`stops-${theme}`] =
          `${String(seen.stops.filter((s) => s.ring).length)}/${String(seen.stops.length)}`;
        pass = pass && stopsPass(seen.stops) && seen.axe === 0;
      }
      await setTheme(browser, "light");
      results.row({ area: "refresh", criterion: "keyboard-focus", shots, measured, pass });
      return shots;
    });
  }
}
