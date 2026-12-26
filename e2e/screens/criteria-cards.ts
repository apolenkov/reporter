// Risk cards: product names in the blocked/at-risk area stay whole at 320 and
// 390 in both themes for head and lead, words never break by letter on Trends
// and cards at 320/390/1440 in both themes, and the report panel keeps its
// toggles inside at 390 and 768 in both themes while both filters fit at 320.
import assert from "node:assert/strict";

import { EXAMPLE_WORDS, LEAD_FORM_FIXTURE } from "../setup/fixture-data.js";
import type { ShotBrowser } from "./browser-runner.js";
import {
  bodyText,
  boxesOf,
  buttonInViewport,
  horizontalOverflow,
  longestWords,
  wordBreaks,
} from "./criteria-measure.js";
import { evalIn, LABELS, openAt, type Results, setTheme, shoot } from "./criteria-support.js";

const HEAD_REPORT = `/head/report/${LEAD_FORM_FIXTURE.reportId}`;
const LEAD_WEEK = `/reporter/report/${LEAD_FORM_FIXTURE.reportId}`;
const RISK_AREA = "risk-cards";
const PHONE = 320;
const MOBILE = 390;
const FULL_HD = 1440;
const TABLET = 768;
const RISK_WIDTHS = [PHONE, MOBILE] as const;
const WORD_WIDTHS = [PHONE, MOBILE, FULL_HD] as const;
const SWITCH_WIDTHS = [MOBILE, TABLET] as const;
const WORD_MIN_CHARS = 8;
const WORD_PROBE_LIMIT = 8;
const NAME_LIMIT_CHARS = 80;
const EDGE_TOLERANCE_PX = 1;

interface StatusName {
  readonly status: string;
  readonly name: string;
  readonly truncated: boolean;
}

const STATUS_NAMES_SCRIPT = String.raw`((statuses, nameLimit) => {
  const out = [];
  for (const status of statuses) {
    const pills = Array.from(document.querySelectorAll('main *')).filter((element) =>
      element.children.length === 0 && (element.textContent ?? '').trim() === status);
    for (const pill of pills) {
      const card = pill.closest('section, article, [role="region"]') ?? document.body;
      const title = card.querySelector('[data-part="title"]') ?? card.querySelector('h2, h3');
      if (!title) continue;
      const holder = title.querySelector('span, div') ?? title;
      out.push({
        status,
        name: (title.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, nameLimit),
        truncated: holder.scrollWidth > holder.clientWidth + 1,
      });
    }
  }
  return out;
})`;

/** The product-name elements shown next to a blocked or at-risk status pill. */
function statusProductNames(browser: ShotBrowser): Promise<StatusName[]> {
  const statuses = JSON.stringify([LABELS.blocked, LABELS.atRisk]);
  return evalIn<StatusName[]>(
    browser,
    `${STATUS_NAMES_SCRIPT}(${statuses}, ${String(NAME_LIMIT_CHARS)})`,
  );
}

/** Both risk widths × both themes for one side of the report. */
async function riskShots(browser: ShotBrowser, directory: string, who: string): Promise<string[]> {
  const path = who === "head" ? HEAD_REPORT : LEAD_WEEK;
  const files: string[] = [];
  for (const width of RISK_WIDTHS) {
    for (const theme of ["light", "dark"] as const) {
      await setTheme(browser, theme);
      await openAt(browser, path, width);
      files.push(
        await shoot(
          browser,
          directory,
          `risk-cards-product-names-${who}-${String(width)}-${theme}`,
        ),
      );
    }
  }
  await setTheme(browser, "light");
  return files;
}

interface TwoSides {
  readonly head: ShotBrowser;
  readonly lead: ShotBrowser;
}

/** One side of the report: probe names at 320, then risk shots in both themes. */
async function riskSide(
  browser: ShotBrowser,
  directory: string,
  who: string,
): Promise<{ names: StatusName[]; shots: string[] }> {
  await openAt(browser, who === "head" ? HEAD_REPORT : LEAD_WEEK, PHONE);
  const names = await statusProductNames(browser);
  return { names, shots: await riskShots(browser, directory, who) };
}

/** names in the blocked/at-risk area stay whole at 320 and 390 for head and lead. */
async function riskSides(
  entries: readonly { who: string; browser: ShotBrowser }[],
  directory: string,
): Promise<{ shots: string[]; report: Record<string, unknown>; found: boolean; clipped: boolean }> {
  const shots: string[] = [];
  const report: Record<string, unknown> = {};
  let found = false;
  let clipped = false;
  for (const side of entries) {
    const seen = await riskSide(side.browser, directory, side.who);
    found = found || seen.names.length > 0;
    clipped = clipped || seen.names.some((entry) => entry.truncated);
    report[side.who] = seen.names;
    shots.push(...seen.shots);
  }
  return { shots, report, found, clipped };
}

export async function checkRiskNames(
  sides: TwoSides,
  results: Results,
  directory: string,
): Promise<void> {
  const entries: readonly { who: string; browser: ShotBrowser }[] = [
    { who: "head", browser: sides.head },
    { who: "lead", browser: sides.lead },
  ];
  await results.check(RISK_AREA, "product-names", async () => {
    const seen = await riskSides(entries, directory);
    const shots = seen.shots;
    const report = seen.report;
    const found = seen.found;
    results.row({
      area: RISK_AREA,
      criterion: "product-names",
      shots,
      measured: found
        ? report
        : { ...report, reason: "no blocked or at-risk names on the screens" },
      pass: found && !seen.clipped,
    });
    return shots;
  });
}

interface WordWidthReport {
  readonly report: Record<string, unknown>;
  readonly broken: boolean;
  readonly examplesAllMissing: boolean;
  readonly shots: string[];
}

/** One width of one page: probe words, then shots in both themes. */
async function wordsAtWidth(
  browser: ShotBrowser,
  job: { directory: string; page: string; id: string },
  width: number,
): Promise<WordWidthReport> {
  const { directory, page, id } = job;
  await openAt(browser, page, width);
  const probe = await wordBreaks(browser, [
    ...EXAMPLE_WORDS,
    ...longestWords(await bodyText(browser), WORD_MIN_CHARS, WORD_PROBE_LIMIT),
  ]);
  const brokenWords = probe.words.filter((entry) => entry.present && entry.lines > 1);
  const missing = probe.words
    .filter((entry) => (EXAMPLE_WORDS as readonly string[]).includes(entry.word) && !entry.present)
    .map((entry) => entry.word);
  const shots: string[] = [];
  for (const theme of ["light", "dark"] as const) {
    await setTheme(browser, theme);
    await openAt(browser, page, width);
    shots.push(
      await shoot(browser, directory, `risk-cards-word-wrap-${id}-${String(width)}-${theme}`),
    );
  }
  return {
    report: { checked: probe.words.length, broken: brokenWords, exampleMissing: missing },
    broken: brokenWords.length > 0,
    examplesAllMissing: missing.length === EXAMPLE_WORDS.length,
    shots,
  };
}

/** One page: every width in sequence, both themes each, verdict per page. */
async function wordsOnPage(
  results: Results,
  directory: string,
  page: { id: string; browser: ShotBrowser; path: string },
): Promise<void> {
  const shots: string[] = [];
  const report: Record<string, unknown> = {};
  let broken = false;
  let missingEverywhere = true;
  for (const width of WORD_WIDTHS) {
    const seen = await wordsAtWidth(
      page.browser,
      { directory, page: page.path, id: page.id },
      width,
    );
    broken = broken || seen.broken;
    missingEverywhere = missingEverywhere && seen.examplesAllMissing;
    report[`${String(width)}px`] = seen.report;
    shots.push(...seen.shots);
  }
  await setTheme(page.browser, "light");
  results.row({
    area: RISK_AREA,
    criterion: "word-wrap",
    shots,
    measured: { page: page.id, ...report },
    pass: !broken && !missingEverywhere,
  });
}

/** words — the example names when present — never break by letter. */
export async function checkWordBreaks(
  sides: TwoSides,
  results: Results,
  directory: string,
): Promise<void> {
  const pages: readonly { id: string; browser: ShotBrowser; path: string }[] = [
    { id: "head-trends", browser: sides.head, path: "/reports/trends" },
    { id: "head-cards", browser: sides.head, path: HEAD_REPORT },
    { id: "lead-trends", browser: sides.lead, path: "/reports/trends" },
    { id: "lead-cards", browser: sides.lead, path: LEAD_WEEK },
  ];
  for (const page of pages) {
    await results.check(RISK_AREA, "word-wrap", async () => {
      await wordsOnPage(results, directory, page);
      return [];
    });
  }
}

const SWITCH_INSET_SCRIPT = `((label) => {
  const group = document.querySelector('[aria-label=' + JSON.stringify(label) + ']');
  const panel = group?.closest('section, [role="region"], header');
  if (!panel || !group) return null;
  const p = panel.getBoundingClientRect();
  const t = group.getBoundingClientRect();
  return { left: Math.round(p.left - t.left), right: Math.round(t.right - p.right) };
})`;

interface SwitchContext {
  readonly head: ShotBrowser;
  readonly directory: string;
  readonly inside: Record<string, unknown>;
}

/** One width × theme: the report/slides switch stays inside its panel. */
async function switchAtWidth(
  context: SwitchContext,
  width: number,
  theme: "light" | "dark",
): Promise<{ shot: string; inside: boolean }> {
  const { head, directory, inside } = context;
  await setTheme(head, theme);
  await openAt(head, HEAD_REPORT, width);
  const groupBox = await boxesOf(head, `[aria-label="${LABELS.headReport.viewAria}"]`);
  const inset = await evalIn<{ left: number; right: number } | null>(
    head,
    `${SWITCH_INSET_SCRIPT}(${JSON.stringify(LABELS.headReport.viewAria)})`,
  );
  const horizontal = await horizontalOverflow(head);
  assert(groupBox.length === 1, `Expected one report/slides switch at ${String(width)}px`);
  assert(inset !== null, `The switch has no panel ancestor at ${String(width)}px`);
  assert(horizontal === null, `The page scrolls sideways at ${String(width)}px`);
  const isInside = inset.left >= -EDGE_TOLERANCE_PX && inset.right <= EDGE_TOLERANCE_PX;
  inside[`${String(width)}px-${theme}`] = { inset, inside: isInside };
  const shot = await shoot(head, directory, `risk-cards-controls-switch-${String(width)}-${theme}`);
  return { shot, inside: isInside };
}

/** the switch stays inside at 390 and 768 in both themes; filters fit at 320. */
export async function checkPanelControls(
  head: ShotBrowser,
  results: Results,
  directory: string,
): Promise<void> {
  await results.check(RISK_AREA, "panel-controls", async () => {
    const shots: string[] = [];
    const inside: Record<string, unknown> = {};
    let allInside = true;
    for (const width of SWITCH_WIDTHS) {
      for (const theme of ["light", "dark"] as const) {
        const seen = await switchAtWidth({ head, directory, inside }, width, theme);
        shots.push(seen.shot);
        allInside = allInside && seen.inside;
      }
    }
    await setTheme(head, "light");
    const [submitted, all, filterShot] = await filtersAt320(head, directory);
    shots.push(filterShot);
    results.row({
      area: RISK_AREA,
      criterion: "panel-controls",
      shots,
      measured: { inside, submitted, all },
      pass: allInside && submitted.visible && all.visible,
    });
    return shots;
  });
}

/** Both filter buttons at 320 must sit inside the viewport, with a shot. */
async function filtersAt320(
  head: ShotBrowser,
  directory: string,
): Promise<[{ visible: boolean }, { visible: boolean }, string]> {
  await openAt(head, HEAD_REPORT, PHONE);
  const submitted = await buttonInViewport(head, LABELS.headReport.filterSubmitted);
  const all = await buttonInViewport(head, LABELS.headReport.filterAll);
  const shot = await shoot(head, directory, "risk-cards-controls-filters-320");
  return [submitted, all, shot];
}
