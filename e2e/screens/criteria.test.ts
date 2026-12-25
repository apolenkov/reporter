// The criteria run: one scenario over the already-running app that measures
// the open criteria of the shot cards and writes results.tsv — one line per
// criterion: card, criterion, shot(s), measured value, verdict word.
// A failed criterion records a miss with its reason and never stops the
// others. Language: the Russian interface; themes and widths as each names.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import test from "node:test";

import { verifyInstalledAgentBrowser } from "../setup/environment/agent-browser-version.js";
import { checkEmails } from "./audit/criteria-letters.js";
import { checkEscalation, checkPdfChrome, checkReviewStates } from "./audit/criteria-records.js";
import {
  checkAssistant,
  checkEnglishScreens,
  checkFirstRecord,
  checkGuidedSteps,
  checkSmallLabels,
} from "./audit/criteria-screens.js";
import {
  type BrowserConfig,
  createBrowserConfig,
  disposeBrowserConfig,
  openSession,
  type ShotBrowser,
} from "./browser-runner.js";
import {
  checkHeaderRow,
  checkLongName,
  checkUserRows,
  checkWidthsAndAxe,
} from "./criteria-admin.js";
import { checkPanelControls, checkRiskNames, checkWordBreaks } from "./criteria-cards.js";
import { runCircle } from "./criteria-circle.js";
import { LONG_WORD } from "./criteria-measure.js";
import {
  checkKeyboardPass,
  checkLayoutShift,
  checkMainScreensShots,
  checkStaleNotice,
} from "./criteria-refresh.js";
import { createCatalogProduct, createResults, type Results, signIn } from "./criteria-support.js";
import { SHOTS_DIR_ENV, shotsDirectory } from "./screen-catalog.js";

const RUN_SESSIONS = ["admin", "lead", "head", "viewer"] as const;
type RunSession = (typeof RUN_SESSIONS)[number];
type Sessions = Record<RunSession, ShotBrowser>;
const EXAMPLE_PRODUCT = "Платёжный конвейер безопасности"; // allow-cyrillic: the Russian product name is the test data
const TEST_TIMEOUT_MS = 50 * 60_000;
const VERSION_TIMEOUT_MS = 60_000;

/** One open agent-browser config, four Russian sessions, and the results file. */
async function openRunSessions(config: BrowserConfig): Promise<Sessions> {
  const sessions = {} as Sessions;
  for (const name of RUN_SESSIONS) {
    const browser = openSession(config, name);
    await signIn(browser, name);
    sessions[name] = browser;
  }
  return sessions;
}

/** Admin users: header row, user rows, the 34-letter product name, widths and axe. */
async function phaseAdmin(sessions: Sessions, results: Results, directory: string): Promise<void> {
  await checkHeaderRow(sessions.admin, results, directory);
  await checkUserRows(sessions.admin, results, directory);
  const created = await createCatalogProduct(sessions.admin, LONG_WORD);
  results.row({
    card: "admin-users",
    criterion: "longname-данные", // allow-cyrillic: report value for the owner
    shots: [],
    measured: created,
    pass: created.created,
  });
  const example = await createCatalogProduct(sessions.admin, EXAMPLE_PRODUCT);
  results.row({
    card: "risk-cards",
    criterion: "№5-данные",
    shots: [],
    measured: example,
    pass: example.created,
  });
  await checkLongName(sessions, results, directory);
  await checkWidthsAndAxe(sessions.admin, results, directory);
}

/** Refresh: the stale notice, the layout shift, the six main screens, keyboard. */
async function phaseRefresh(
  sessions: Sessions,
  results: Results,
  directory: string,
): Promise<void> {
  await checkStaleNotice(sessions.head, results, directory);
  await checkLayoutShift(sessions, results);
  await checkMainScreensShots(sessions, results, directory);
  await checkKeyboardPass(sessions, results, directory);
  await checkFirstRecord(sessions.lead, results, directory);
  await checkGuidedSteps(sessions.lead, results, directory);
}

/** Risk names, word breaks, panel controls, small labels and the assistant. */
async function phaseCards(sessions: Sessions, results: Results, directory: string): Promise<void> {
  await checkRiskNames({ head: sessions.head, lead: sessions.lead }, results, directory);
  await checkWordBreaks({ head: sessions.head, lead: sessions.lead }, results, directory);
  await checkPanelControls(sessions.head, results, directory);
  await checkSmallLabels(sessions, results, directory);
  await checkAssistant(sessions, results, directory);
}

/** The record circle, review states, letters and the English screens. */
async function phaseCircle(sessions: Sessions, results: Results, directory: string): Promise<void> {
  await checkReviewStates({ head: sessions.head, viewer: sessions.viewer }, results, directory);
  await runCircle(results, directory, sessions.admin);
  await checkEmails(sessions.viewer, results, directory);
  await checkPdfChrome(results, directory);
  await checkEscalation(sessions.head, results, directory);
  await checkEnglishScreens(sessions, results, directory);
}

void test(
  "the criteria run measures every open shot criterion and writes results.tsv",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await verifyInstalledAgentBrowser(AbortSignal.timeout(VERSION_TIMEOUT_MS));
    const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
    await mkdir(directory, { recursive: true });
    const results = createResults(directory);
    const config = await createBrowserConfig();
    const opened: ShotBrowser[] = [];
    try {
      const sessions = await openRunSessions(config);
      opened.push(...Object.values(sessions));
      await phaseAdmin(sessions, results, directory);
      await phaseRefresh(sessions, results, directory);
      await phaseCards(sessions, results, directory);
      await phaseCircle(sessions, results, directory);
      await results.save();
      assert(results.lines.length > 0, "results.tsv would be empty");
    } finally {
      for (const browser of opened) await browser.close().catch(() => undefined);
      await disposeBrowserConfig(config.configDir);
    }
  },
);
