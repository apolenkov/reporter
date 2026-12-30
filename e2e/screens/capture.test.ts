import assert from "node:assert/strict";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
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
import { evalIn } from "./criteria-support.js";
import {
  type AxeMode,
  devLoginPath,
  expectedShotCount,
  isAxeViolation,
  landingPath,
  parseAxeMode,
  parseShotLocale,
  parseShotPart,
  parseShotScope,
  parseShotScreens,
  type Screen,
  screensFor,
  sessionsFor,
  SHOT_AXE_ENV,
  SHOT_LOCALE_ENV,
  SHOT_SCOPE,
  SHOT_SCREENS_ENV,
  SHOT_THEME_ENV,
  SHOT_WIDTHS_ENV,
  shotFile,
  type ShotPart,
  SHOTS_DIR_ENV,
  type ShotScope,
  shotsDirectory,
  type ShotSession,
  type ShotTheme,
  shotUrl,
} from "./screen-catalog.js";

const VIEWPORT_HEIGHT = 900;
const PHONE_WIDTH = 360;
const JOB_ROW_LIMIT = 64;
const SCREEN_LOCALE: AppLocale = parseShotLocale(process.env[SHOT_LOCALE_ENV]);

/** Where a run writes, what it shoots and where recorded violations go. */
interface ShotOutput {
  readonly directory: string;
  readonly part: ShotPart;
  /** Set only in the record mode; unset keeps the strict zero-violation rule. */
  readonly axeLog: string | undefined;
}

/** What one run captures: an owned browser config, its output and its screens. */
interface RunPlan {
  readonly config: BrowserConfig;
  readonly output: ShotOutput;
  readonly screens: readonly Screen[];
}

/** One open session writing into the run's output. */
interface SessionCapture {
  readonly browser: ShotBrowser;
  readonly output: ShotOutput;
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
      ? ["wait", "--text", screen.ready.text[SCREEN_LOCALE]]
      : ["wait", "--fn", screen.ready.fn];
  await browser.run(args);
}

async function assertTheme(browser: ShotBrowser, theme: string): Promise<void> {
  await browser.run(["wait", "--fn", `document.documentElement.dataset.theme === "${theme}"`]);
}

async function auditShot(target: SessionCapture, label: string): Promise<void> {
  try {
    await auditAccessibilityWith(label, (args) => target.browser.run(args));
  } catch (error: unknown) {
    const { axeLog } = target.output;
    if (axeLog === undefined || !isAxeViolation(error, label)) throw error;
    await appendFile(axeLog, `${error.message}\n`, "utf8");
  }
}

// The table can scroll inside a page whose own width passes the overflow audit.
async function checkJobRows(browser: ShotBrowser): Promise<void> {
  const failures = await evalIn<string[]>(
    browser,
    `(async () => {
    await document.fonts.ready;
    const root = document.documentElement;
    const original = root.style.fontSize;
    const errors = [];
    try {
      for (const scale of ["100%", "160%"]) {
        root.style.fontSize = scale;
        for (const row of document.querySelectorAll('[data-testid^="jobs-row-"]')) {
          const frame = row.closest('table').parentElement;
          const buttons = row.querySelectorAll('button');
          const bounds = frame.getBoundingClientRect();
          if (frame.scrollWidth > frame.clientWidth || buttons.length !== 3 ||
              [...buttons].some(button => {
                const box = button.getBoundingClientRect();
                return !box.width || box.left < bounds.left || box.right > bounds.right;
              })) errors.push(scale + " actions");
          if (scale === "100%" && row.offsetHeight > ${String(JOB_ROW_LIMIT)}) errors.push("height " + row.offsetHeight);
        }
      }
    } finally {
      root.style.fontSize = original;
    }
    return errors;
  })()`,
  );
  assert.deepEqual(failures, [], "Failed job rows must stay compact and show all actions");
}

async function captureShot(target: SessionCapture, shot: Shot): Promise<void> {
  const label = `${shot.screen.id} at ${String(shot.width)} ${shot.theme}`;
  await target.browser.run(["set", "viewport", String(shot.width), String(VIEWPORT_HEIGHT)]);
  await target.browser.run(["open", shotUrl(E2E_BASE_URL, shot.screen.path)]);
  await waitReady(target.browser, shot.screen);
  await assertTheme(target.browser, shot.theme);
  await auditShot(target, label);
  if (shot.screen.id === "admin-jobs" && shot.width === PHONE_WIDTH) {
    await checkJobRows(target.browser);
  }
  await target.browser.run([
    "screenshot",
    "--full",
    join(target.output.directory, shotFile(shot.screen, shot.width, shot.theme)),
  ]);
}

/** One theme for every screen: the theme cookie once, then the part's widths. */
async function captureTheme(
  target: SessionCapture,
  theme: ShotTheme,
  screens: readonly Screen[],
): Promise<number> {
  await target.browser.run(["cookies", "set", THEME_COOKIE, theme, "--url", E2E_BASE_URL]);
  let captured = 0;
  for (const screen of screens) {
    for (const width of target.output.part.widths) {
      await captureShot(target, { screen, theme, width });
      captured += 1;
    }
  }
  return captured;
}

/** The screenshots of one session: its own browser profile, closed when done. */
async function captureSession(run: RunPlan, session: ShotSession): Promise<number> {
  const browser = openSession(run.config, session);
  try {
    await browser.run(["cookies", "set", LOCALE_COOKIE, SCREEN_LOCALE, "--url", E2E_BASE_URL]);
    if (session !== "public") await loginAs(browser, session);
    const screens = run.screens.filter((candidate) => candidate.session === session);
    const target: SessionCapture = { browser, output: run.output };
    let captured = 0;
    for (const theme of run.output.part.themes) {
      captured += await captureTheme(target, theme, screens);
    }
    return captured;
  } finally {
    await browser.close();
  }
}

/** The output of this run from the environment; a recorded run starts an empty log. */
async function prepareOutput(scope: ShotScope, picked: boolean): Promise<ShotOutput> {
  const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
  const part = parseShotPart(process.env[SHOT_THEME_ENV], process.env[SHOT_WIDTHS_ENV]);
  const axe: AxeMode = parseAxeMode(process.env[SHOT_AXE_ENV]);
  await mkdir(directory, { recursive: true });
  if (axe === "strict") return { directory, part, axeLog: undefined };
  // A re-shoot of single screens must not empty the log of the whole part.
  const kind = picked ? `${scope}-picked` : scope;
  const name = `axe-${kind}-${part.themes.join("+")}-${part.widths.join("+")}.txt`;
  const axeLog = join(directory, name);
  await writeFile(axeLog, "", "utf8");
  return { directory, part, axeLog };
}

void test("every screen of the scope is shot at the run's widths and themes, axe clean unless recorded", async () => {
  await verifyInstalledAgentBrowser(AbortSignal.timeout(60_000));
  const scope: ShotScope = parseShotScope(process.env[SHOT_SCOPE]);
  const all = screensFor(scope);
  const screens = parseShotScreens(process.env[SHOT_SCREENS_ENV], all);
  const output = await prepareOutput(scope, screens.length < all.length);
  const config = await createBrowserConfig();
  try {
    const run: RunPlan = { config, output, screens };
    const counts: number[] = [];
    for (const session of sessionsFor(run.screens)) {
      counts.push(await captureSession(run, session));
    }
    const captured = counts.reduce((total, count) => total + count, 0);
    const expected = expectedShotCount(run.screens, output.part);
    const { widths, themes } = output.part;
    assert.equal(
      captured,
      expected,
      `expected ${String(expected)} screenshots (${String(widths.length)} widths × ${String(
        themes.length,
      )} themes), captured ${String(captured)}`,
    );
  } finally {
    await disposeBrowserConfig(config.configDir);
  }
});
