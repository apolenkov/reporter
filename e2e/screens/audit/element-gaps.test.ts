// Element-gap run: do neighbouring visible elements touch or crowd each other
// on any screen? For every screen of the shot catalog, at 1440, 768 and 360,
// and again at 360 with the root font at 160 %, the scenario collects visible
// controls, labels, icons, texts, cards and page blocks, pairs those sharing a
// nearest parent and measures the gap between the pair with
// getBoundingClientRect: horizontally when they share a row band, vertically
// when they share a column band. Every measured pair writes one line to
// element-gaps.tsv in $SHOTS_DIR: role, screen, width, font, kind, pair, gap,
// measure, selectors. A negative gap marks an overlap. Gaps below the measure
// never fail the run; only a sign-in or a screen that never loads does.
//
// The measure: at least 8 px between neighbouring visible elements, at least
// 16 px between page blocks (a block is an element that itself contains
// measured elements, or a section-like container).
//
// Groups that are tight on purpose are NOT violations. Each is named here with
// its reason, and the page script skips exactly these pairs:
//   - table cells and rows: the shared parent is inside a `table`;
//   - segments of one toggle: the parent is a radiogroup or a pill track
//     (`[role=group]` with the track padding `p-0.5`);
//   - tabs sharing one line: the parent is a tab list (`[role=tablist]`,
//     `[data-slot=tabs-list]`);
//   - an icon inside a button or a badge: the element sits inside an
//     interactive control, so the control is measured as one leaf;
//   - words of one line of text: text runs live inside one element and one
//     element never pairs with itself;
//   - list rows separated by a line: `li` siblings whose rows carry a visible
//     bottom border.
// Nothing else is skipped here: doubtful gaps stay in the TSV for the owner.
import assert from "node:assert/strict";
import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";

import { LOCALE_COOKIE } from "@weeklyreport/shared";

import { verifyInstalledAgentBrowser } from "../../setup/environment/agent-browser-version.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import {
  type BrowserConfig,
  createBrowserConfig,
  disposeBrowserConfig,
  openSession,
  type ShotBrowser,
} from "../browser-runner.js";
import { evalIn, shoot, signIn, waitFn } from "../criteria-support.js";
import {
  APP_SCREENS,
  parseShotScreens,
  type Screen,
  sessionsFor,
  SHOT_SCREENS_ENV,
  SHOTS_DIR_ENV,
  shotsDirectory,
  type ShotSession,
  shotUrl,
} from "../screen-catalog.js";

const screens = parseShotScreens(process.env[SHOT_SCREENS_ENV], APP_SCREENS);
const VIEWPORT_HEIGHT = 900;
const TEST_TIMEOUT_MS = 60 * 60_000;
const VERSION_TIMEOUT_MS = 60_000;
const ELEMENT_MEASURE_PX = 8;
const BLOCK_MEASURE_PX = 16;
const ROWS_LIMIT = 6000;
const RUN_LOCALE = "ru";

/** One measured variant: a viewport width plus the root font size it uses. */
interface Variant {
  readonly width: number;
  readonly font: "100%" | "160%";
}

const VARIANTS: readonly Variant[] = [
  { width: 1440, font: "100%" },
  { width: 768, font: "100%" },
  { width: 360, font: "100%" },
  { width: 360, font: "160%" },
];

/** One measured pair as the page reports it; the selectors stay page-side. */
interface PairRow {
  readonly kind: "element" | "block";
  readonly pair: string;
  readonly gap: number;
  readonly selA: string;
  readonly selB: string;
}

const MEASURE_SCRIPT = `(() => {
  const INTERACTIVE = "a[href],button,input:not([type=hidden]),select,textarea,summary," +
    "[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=radio]," +
    "[role=combobox],[role=switch]";
  const CANDIDATE = [
    INTERACTIVE,
    "label",
    "h1,h2,h3,h4,h5,h6,p,blockquote,figcaption",
    "li",
    "img,svg[role=img],[role=status]",
    "section,article,fieldset,table,form,figure",
    "main > *",
  ].join(",");
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width >= 2 && r.height >= 2;
  };
  const roleOf = (el) => {
    const ar = el.getAttribute("role");
    if (ar !== null) return ar;
    const tag = el.tagName.toLowerCase();
    if (tag === "a") return "link";
    if (tag === "input" || tag === "select" || tag === "textarea") return "field";
    if (tag === "label") return "label";
    if (tag === "button") return "button";
    if (/^h[1-6]$/.test(tag)) return "heading";
    if (tag === "img" || tag === "svg") return "icon";
    if (tag === "ul" || tag === "ol") return "list";
    if (tag === "li") return "item";
    if (tag === "p" || tag === "blockquote" || tag === "figcaption") return "text";
    return "block";
  };
  const BLOCK_ROLES = new Set(["block", "list"]);
  const selOf = (el) => {
    const tid = el.getAttribute("data-testid");
    if (tid !== null) return "[data-testid=" + tid + "]";
    if (el.id !== "") return "#" + el.id;
    const tag = el.tagName.toLowerCase();
    const parent = el.parentElement;
    if (parent === null) return tag;
    const same = [...parent.children].filter((c) => c.tagName === el.tagName);
    const idx = same.indexOf(el) + 1;
    return tag + (same.length > 1 ? ":nth-of-type(" + idx + ")" : "");
  };
  const all = [...document.querySelectorAll(CANDIDATE)].filter(visible);
  const set = new Set(all);
  const keep = all.filter((el) => {
    const host = el.closest(INTERACTIVE);
    if (host !== null && host !== el) return false;
    let p = el.parentElement;
    while (p !== null) {
      if (set.has(p)) {
        const a = el.getBoundingClientRect();
        const b = p.getBoundingClientRect();
        const near = (x, y) => Math.abs(x - y) < 2;
        if (near(a.left, b.left) && near(a.right, b.right) && near(a.top, b.top) &&
            near(a.bottom, b.bottom)) return false;
      }
      p = p.parentElement;
    }
    return true;
  });
  const inner = new Set();
  for (const el of keep) {
    let p = el.parentElement;
    while (p !== null) {
      if (set.has(p)) inner.add(p);
      p = p.parentElement;
    }
  }
  const kindOf = (el) =>
    inner.has(el) || BLOCK_ROLES.has(roleOf(el)) ? "block" : "element";
  const groups = new Map();
  for (const el of keep) {
    const key = el.parentElement ?? document.body;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(el);
  }
  const EXCLUDED = [
    { test: (p) => p.closest("table") !== null },
    { test: (p) => p.matches("[role=radiogroup],[role=tablist],[data-slot=tabs-list]") ||
        (p.matches("[role=group]") && typeof p.className === "string" &&
         (p.className.includes("p-0.5") ||
          p.className.includes("bg-[var(--color-surface-empty)]"))) },
    { test: (p) => (p.tagName === "UL" || p.tagName === "OL") &&
        [...p.children].some((c) => parseFloat(getComputedStyle(c).borderBottomWidth) > 0) },
  ];
  const overlap = (a1, a2, b1, b2) => Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
  const entryFor = (a, b, gap) => ({
    kind: kindOf(a) === "block" && kindOf(b) === "block" ? "block" : "element",
    pair: roleOf(a) + "\\u2194" + roleOf(b),
    gap,
    selA: selOf(a),
    selB: selOf(b),
  });
  const rows = [];
  for (const [parent, kids] of groups) {
    if (kids.length < 2 || EXCLUDED.some((x) => x.test(parent))) continue;
    const rects = new Map(kids.map((k) => [k, k.getBoundingClientRect()]));
    const rowBand = (a, b) => overlap(a.top, a.bottom, b.top, b.bottom) >
      0.5 * Math.min(a.height, b.height);
    const colBand = (a, b) => overlap(a.left, a.right, b.left, b.right) >
      0.5 * Math.min(a.width, b.width);
    const byLeft = [...kids].sort((x, y) =>
      rects.get(x).left - rects.get(y).left || rects.get(x).top - rects.get(y).top);
    for (let i = 0; i + 1 < byLeft.length; i += 1) {
      const ra = rects.get(byLeft[i]);
      const rb = rects.get(byLeft[i + 1]);
      if (!rowBand(ra, rb)) continue;
      rows.push(entryFor(byLeft[i], byLeft[i + 1], Math.round((rb.left - ra.right) * 10) / 10));
    }
    const byTop = [...kids].sort((x, y) =>
      rects.get(x).top - rects.get(y).top || rects.get(x).left - rects.get(y).left);
    for (let i = 0; i + 1 < byTop.length; i += 1) {
      const ra = rects.get(byTop[i]);
      const rb = rects.get(byTop[i + 1]);
      if (!colBand(ra, rb)) continue;
      rows.push(entryFor(byTop[i], byTop[i + 1], Math.round((rb.top - ra.bottom) * 10) / 10));
    }
  }
  return rows.slice(0, ${ROWS_LIMIT});
})()`;

/** The TSV columns: what each measure is called in the file. */
const HEADER_ROW = [
  "роль",
  "экран",
  "ширина",
  "шрифт",
  "вид",
  "пара",
  "зазор",
  "мера",
  "селектор",
].join("\t"); // allow-cyrillic: TSV column names are the file format

const KIND_LABELS = { element: "элемент", block: "блок" } as const; // allow-cyrillic: TSV kind words are the file format

/** The page-side wait the catalog uses for each screen. */
const waitScreen = async (browser: ShotBrowser, screen: Screen): Promise<void> => {
  if ("text" in screen.ready) {
    await browser.run(["wait", "--text", screen.ready.text[RUN_LOCALE]]);
    return;
  }
  await waitFn(browser, screen.ready.fn, `${screen.id} ready`);
};

const cell = (value: string): string => value.replaceAll(/[\t\n\r]/gu, " ");

/** One measured screen: the session, the screen, the variant and the output file. */
interface Job {
  readonly session: ShotSession;
  readonly screen: Screen;
  readonly variant: Variant;
  readonly file: string;
}

/** One TSV line for one measured pair; a negative gap is an overlap. */
function tsvRow(job: Job, entry: PairRow): { row: string; below: boolean; overlap: boolean } {
  const measure = entry.kind === "block" ? BLOCK_MEASURE_PX : ELEMENT_MEASURE_PX;
  const kind = KIND_LABELS[entry.kind] + (entry.gap < 0 ? "+наложение" : ""); // allow-cyrillic: the overlap mark is part of the TSV value
  const row = [
    job.session,
    job.screen.id,
    String(job.variant.width),
    job.variant.font,
    cell(kind),
    cell(entry.pair),
    entry.gap.toFixed(1),
    String(measure),
    `${cell(entry.selA)} | ${cell(entry.selB)}`,
  ].join("\t");
  return { row, below: entry.gap < measure, overlap: entry.gap < 0 };
}

interface Counts {
  rows: number;
  below: number;
  overlap: number;
}

/** One screen at one variant: open, settle, measure every sibling pair, append rows. */
async function measureAt(browser: ShotBrowser, job: Job): Promise<Counts> {
  await browser.run(["set", "viewport", String(job.variant.width), String(VIEWPORT_HEIGHT)]);
  await browser.run(["open", shotUrl(E2E_BASE_URL, job.screen.path)]);
  await waitScreen(browser, job.screen);
  if (job.variant.font !== "100%") {
    await evalIn<unknown>(
      browser,
      `document.documentElement.style.fontSize = ${JSON.stringify(job.variant.font)}`,
    );
  }
  const entries = await evalIn<PairRow[]>(browser, MEASURE_SCRIPT);
  if (process.env[SHOT_SCREENS_ENV]) {
    const name = `gaps-${job.screen.id}-${String(job.variant.width)}-${job.variant.font}`;
    await shoot(browser, dirname(job.file), name);
  }
  const lines = entries.map((entry) => tsvRow(job, entry));
  await appendFile(job.file, `${lines.map((line) => line.row).join("\n")}\n`, "utf8");
  return {
    rows: lines.length,
    below: lines.filter((line) => line.below).length,
    overlap: lines.filter((line) => line.overlap).length,
  };
}

const addCounts = (total: Counts, part: Counts): Counts => ({
  rows: total.rows + part.rows,
  below: total.below + part.below,
  overlap: total.overlap + part.overlap,
});

/** Every catalog screen of one session at every variant, on an open browser. */
async function measureScreens(
  browser: ShotBrowser,
  session: ShotSession,
  file: string,
): Promise<Counts> {
  let total: Counts = { rows: 0, below: 0, overlap: 0 };
  for (const screen of screens.filter((candidate) => candidate.session === session)) {
    for (const variant of VARIANTS) {
      total = addCounts(total, await measureAt(browser, { session, screen, variant, file }));
    }
  }
  return total;
}

/** One session's screens: signed in once, closed when done. */
async function measureSession(
  config: BrowserConfig,
  session: ShotSession,
  file: string,
): Promise<Counts> {
  const browser = openSession(config, session);
  try {
    if (session === "public") {
      await browser.run(["cookies", "set", LOCALE_COOKIE, RUN_LOCALE, "--url", E2E_BASE_URL]);
    } else {
      await signIn(browser, session);
    }
    return await measureScreens(browser, session, file);
  } finally {
    await browser.close();
  }
}

void test(
  "the element-gaps run measures every neighbouring pair on every screen and writes element-gaps.tsv",
  { timeout: TEST_TIMEOUT_MS },
  async () => {
    await verifyInstalledAgentBrowser(AbortSignal.timeout(VERSION_TIMEOUT_MS));
    const directory = shotsDirectory(process.env[SHOTS_DIR_ENV]);
    await mkdir(directory, { recursive: true });
    const file = join(directory, "element-gaps.tsv");
    await writeFile(file, `${HEADER_ROW}\n`, "utf8");
    const sessions: ShotSession[] = [...sessionsFor(screens)];
    const config = await createBrowserConfig();
    let total: Counts = { rows: 0, below: 0, overlap: 0 };
    try {
      for (const session of sessions) {
        total = addCounts(total, await measureSession(config, session, file));
      }
    } finally {
      await disposeBrowserConfig(config.configDir);
    }
    assert(total.rows > 0, "the run measured no pair");
    // allow-cyrillic: the closing summary line is written for the owner
    console.log(
      `Итог: пар ${String(total.rows)}, ниже меры ${String(total.below)}, наложений ${String(total.overlap)}`,
    );
  },
);
