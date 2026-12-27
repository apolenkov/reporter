import assert from "node:assert/strict";
import test from "node:test";

import english from "../../../apps/web/src/i18n/messages/en/head-reports.json" with { type: "json" };
import russian from "../../../apps/web/src/i18n/messages/ru/head-reports.json" with { type: "json" };
import { verifyInstalledAgentBrowser } from "../../setup/environment/agent-browser-version.js";
import {
  createBrowserConfig,
  disposeBrowserConfig,
  openSession,
  type ShotBrowser,
} from "../browser-runner.js";
import { evalIn, openAt, setLocale, signIn, waitFn } from "../criteria-support.js";

const VERSION_TIMEOUT_MS = 60_000;
const RUN_TIMEOUT_MS = 9 * 60_000;
const MAX_SHIFT = 1;
const VIEWS = [
  { width: 1440, font: "100%" },
  { width: 360, font: "100%" },
  { width: 360, font: "160%" },
];
const QUEUE = "#lead-summary-heading";
const ISSUES = "#blocked-at-risk-heading";

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

// Measure after two paints, with the cursor at the same viewport coordinates.
async function measure(browser: ShotBrowser, target: string): Promise<Box> {
  return evalIn<Box>(
    browser,
    `(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { x, y, width, height } = (${target}).getBoundingClientRect();
    return { x, y, width, height };
  })()`,
  );
}

function checkPosition(before: Box, after: Box, view: string) {
  const shifts = [
    Math.abs(before.x - after.x),
    Math.abs(before.y - after.y),
    Math.abs(before.width - after.width),
    Math.abs(before.height - after.height),
  ];
  console.log(view, shifts);
  assert(Math.max(...shifts) <= MAX_SHIFT, JSON.stringify({ view, before, after }));
}

const button = (label: string) =>
  `[...document.querySelectorAll('main button')].find(node => node.textContent.trim() === ${JSON.stringify(label)})`;
async function checkFilter(browser: ShotBrowser, locale: "ru" | "en", view: string) {
  const { filterSubmitted, filterAll } = (locale === "ru" ? russian : english).page;
  const initial = button(filterSubmitted);
  await waitFn(browser, `(${initial})?.disabled === false`, view);
  await evalIn(browser, `(${initial}).scrollIntoView({ block: "center", behavior: "instant" })`);
  const before = await measure(browser, initial);
  for (const label of [filterAll, filterSubmitted]) {
    const current = button(label === filterAll ? filterSubmitted : filterAll);
    const option = `[...document.querySelectorAll('[role=menuitem]')].find(node => node.textContent.trim() === ${JSON.stringify(label)})`;
    await evalIn(browser, `(${current}).focus({ preventScroll: true })`);
    await browser.run(["press", "Enter"]);
    await waitFn(browser, `Boolean(${option})`, label);
    await evalIn(browser, `(${option}).click()`);
    await waitFn(
      browser,
      `Boolean(${button(label)}) && !document.querySelector('[role=menu]')`,
      label,
    );
    checkPosition(before, await measure(browser, button(label)), `${view} ${label}`);
  }
}

async function reportFilters(browser: ShotBrowser, locale: "ru" | "en", view: string) {
  const { byLead } = (locale === "ru" ? russian : english).page;
  await checkFilter(browser, locale, `${view} product`);
  await evalIn(browser, `(${button(byLead)}).click()`);
  await waitFn(browser, `(${button(byLead)})?.getAttribute('aria-pressed') === 'true'`, byLead);
  await checkFilter(browser, locale, `${view} lead`);
}

async function roundTrip(browser: ShotBrowser, heading: string, view: string) {
  const queue = heading === QUEUE;
  const selector = queue ? "a" : "button[aria-expanded]";
  const target = `document.querySelector('${heading}')?.closest('header, section')?.querySelector('${selector}')`;
  await waitFn(browser, `Boolean(${target})`, heading);
  await evalIn(browser, `(${target}).scrollIntoView({ block: "center", behavior: "instant" })`);
  const before = await measure(browser, target);
  const x = Math.floor(before.x + before.width / 2);
  const y = Math.floor(before.y + before.height / 2);
  const state = queue
    ? 'new URL(location.href).searchParams.get("queue") === "pending"'
    : `(${target})?.getAttribute("aria-expanded") === "true"`;
  await browser.run(["mouse", "move", String(x), String(y)]);
  for (const active of [true, false]) {
    const hit = `document.elementFromPoint(${String(x)}, ${String(y)})`;
    assert(await evalIn<boolean>(browser, `(${target}).contains(${hit})`));
    await browser.run(["mouse", "down", "left"]);
    await browser.run(["mouse", "up", "left"]);
    await waitFn(browser, `(${state}) === ${String(active)}`, heading);
    if (queue) {
      await waitFn(
        browser,
        `(${target})?.href.includes("queue=pending") === ${String(!active)}`,
        heading,
      );
    }
    const after = await measure(browser, target);
    checkPosition(before, after, `${view} ${heading} ${String(active)}`);
  }
}

async function checkLocale(browser: ShotBrowser, locale: "ru" | "en") {
  await setLocale(browser, locale);
  for (const { width, font } of VIEWS) {
    await openAt(browser, "/head/dashboard", width);
    await waitFn(browser, `document.documentElement.lang === "${locale}"`, locale);
    await evalIn(browser, `document.documentElement.style.fontSize = "${font}"`);
    const view = `${locale} ${String(width)} ${font}`;
    await roundTrip(browser, QUEUE, view);
    await roundTrip(browser, ISSUES, view);
    await openAt(browser, "/head/report", width);
    await waitFn(browser, 'location.pathname.startsWith("/head/report/")', "weekly report");
    await evalIn(browser, `document.documentElement.style.fontSize = "${font}"`);
    await reportFilters(browser, locale, view);
  }
}

void test("dashboard toggles stay under the pointer", { timeout: RUN_TIMEOUT_MS }, async () => {
  await verifyInstalledAgentBrowser(AbortSignal.timeout(VERSION_TIMEOUT_MS));
  const config = await createBrowserConfig();
  const browser = openSession(config, "head");
  try {
    await signIn(browser, "head");
    for (const locale of ["ru", "en"] as const) {
      await checkLocale(browser, locale);
    }
  } finally {
    await browser.close();
    await disposeBrowserConfig(config.configDir);
  }
});
