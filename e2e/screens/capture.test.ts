import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

import { type AppLocale, LOCALE_COOKIE, ROLE_HOME_PATH, THEME_COOKIE } from "@weeklyreport/shared";

import { auditAccessibilityWith } from "../lead-form/tests/screen-quality.js";
import { verifyInstalledAgentBrowser } from "../setup/environment/agent-browser-version.js";
import { E2E_BASE_URL } from "../setup/environment/base-url.js";
import {
  type BrowserConfig,
  createBrowserConfig,
  disposeBrowserConfig,
  openSession,
  type ShotBrowser,
} from "./browser-runner.js";
import {
  devLoginPath,
  expectedShotCount,
  landingPath,
  parseShotScope,
  type Screen,
  screensFor,
  sessionsFor,
  sessionShotCount,
  SHOT_SCOPE,
  SHOT_THEMES,
  SHOT_WIDTHS,
  shotFile,
  SHOTS_DIR_ENV,
  type ShotScope,
  shotsDirectory,
  type ShotSession,
  type ShotTheme,
  shotUrl,
} from "./screen-catalog.js";

const VIEWPORT_HEIGHT = 900;
const SCREEN_LOCALE: AppLocale = "en";

/** What one run captures: an owned browser config, its output folder and its screens. */
interface RunPlan {
  readonly config: BrowserConfig;
  readonly directory: string;
  readonly screens: readonly Screen[];
}

/** One open session writing into the run's output folder. */
interface SessionCapture {
  readonly browser: ShotBrowser;
  readonly directory: string;
}

/** One screenshot of the matrix: a screen at a width in a theme. */
interface Shot {
  readonly screen: Screen;
  readonly theme: ShotTheme;
  readonly width: number;
}

/** The sign-in page links to this fixed dev-login address; the run waits for its redirect. */
async function loginAs(
  browser: ShotBrowser,
  session: Exclude<ShotSession, "public">,
): Promise<void> {
  await browser.run(["open", shotUrl(E2E_BASE_URL, devLoginPath(session))]);
  const home = ROLE_HOME_PATH[session];
  await browser.run([
    "wait",
    "--fn",
    `(location.pathname === "${home}" || location.pathname.startsWith("${landingPath(session)}"))`,
  ]);
}

async function waitReady(browser: ShotBrowser, screen: Screen): Promise<void> {
  const args =
    "text" in screen.ready
      ? ["wait", "--text", screen.ready.text]
      : ["wait", "--fn", screen.ready.fn];
  await browser.run(args);
}

async function assertTheme(browser: ShotBrowser, theme: string): Promise<void> {
  await browser.run(["wait", "--fn", `document.documentElement.dataset.theme === "${theme}"`]);
}

async function captureShot(target: SessionCapture, shot: Shot): Promise<void> {
  const label = `${shot.screen.id} at ${String(shot.width)} ${shot.theme}`;
  await target.browser.run(["set", "viewport", String(shot.width), String(VIEWPORT_HEIGHT)]);
  await target.browser.run(["open", shotUrl(E2E_BASE_URL, shot.screen.path)]);
  await waitReady(target.browser, shot.screen);
  await assertTheme(target.browser, shot.theme);
  await auditAccessibilityWith(label, (args) => target.browser.run(args));
  await target.browser.run([
    "screenshot",
    "--full",
    join(target.directory, shotFile(shot.screen, shot.width, shot.theme)),
  ]);
}

/** One theme for every screen: the theme cookie once, then the whole width row. */
async function captureTheme(
  target: SessionCapture,
  theme: ShotTheme,
  screens: readonly Screen[],
): Promise<void> {
  await target.browser.run(["cookies", "set", THEME_COOKIE, theme, "--url", E2E_BASE_URL]);
  for (const screen of screens) {
    for (const width of SHOT_WIDTHS) {
      await captureShot(target, { screen, theme, width });
    }
  }
}

/** The screenshots of one session: its own browser profile, closed when done. */
async function captureSession(run: RunPlan, session: ShotSession): Promise<number> {
  const browser = openSession(run.config, session);
  try {
    await browser.run(["cookies", "set", LOCALE_COOKIE, SCREEN_LOCALE, "--url", E2E_BASE_URL]);
    if (session !== "public") await loginAs(browser, session);
    const screens = run.screens.filter((candidate) => candidate.session === session);
    const target: SessionCapture = { browser, directory: run.directory };
    for (const theme of SHOT_THEMES) await captureTheme(target, theme, screens);
    return sessionShotCount(screens);
  } finally {
    await browser.close();
  }
}

void test("every screen of the scope is shot at four widths in both themes with a clean axe", async () => {
  await verifyInstalledAgentBrowser(AbortSignal.timeout(60_000));
  const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
  const scope: ShotScope = parseShotScope(process.env[SHOT_SCOPE]);
  await mkdir(directory, { recursive: true });
  const config = await createBrowserConfig();
  try {
    const run: RunPlan = { config, directory, screens: screensFor(scope) };
    const counts: number[] = [];
    for (const session of sessionsFor(run.screens)) {
      counts.push(await captureSession(run, session));
    }
    const captured = counts.reduce((total, count) => total + count, 0);
    const expected = expectedShotCount(run.screens);
    assert.equal(
      captured,
      expected,
      `expected ${String(expected)} screenshots (${String(SHOT_WIDTHS.length)} widths × ${String(
        SHOT_THEMES.length,
      )} themes), captured ${String(captured)}`,
    );
  } finally {
    await disposeBrowserConfig(config.configDir);
  }
});
