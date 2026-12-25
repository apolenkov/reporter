import assert from "node:assert/strict";

// Page-side measurements for the criteria run. Every number the results file
// shows comes from one of these in-page probes, never from a human reading.
import type { ShotBrowser } from "./browser-runner.js";
import { evalIn } from "./criteria-support.js";

/** The example product names whose words must survive 320 and 390 pixels. */
export const EXAMPLE_WORDS = ["Платёжный", "безопасности", "конвейер"] as const;

/** The long word without spaces that must show whole (admin-users №4). */
export const LONG_WORD = "КритерииПроверкаДлинноеНазваниеПродукта";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

export interface RowGeometry {
  readonly label: string;
  readonly height: number;
  readonly top: number;
  readonly bottom: number;
}

/** Horizontal overflow of the document: null when nothing scrolls sideways. */
export function horizontalOverflow(
  browser: ShotBrowser,
): Promise<{ clientWidth: number; scrollWidth: number } | null> {
  return evalIn(
    browser,
    `(() => {
      const root = document.documentElement;
      const scrollWidth = Math.max(root.scrollWidth, document.body.scrollWidth);
      return scrollWidth > root.clientWidth + 1
        ? { clientWidth: root.clientWidth, scrollWidth }
        : null;
    })()`,
  );
}

const RECTS_SCRIPT = String.raw`((selector) => Array.from(document.querySelectorAll(selector)).slice(0, 40).map((element) => {
  const rect = element.getBoundingClientRect();
  return {
    label: (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
    height: Math.round(rect.height),
    top: Math.round(rect.top),
    bottom: Math.round(rect.bottom),
  };
}))`;

/** Rects of the selector rows, so a same-row check stays a plain number compare. */
export function rectsOf(browser: ShotBrowser, selector: string): Promise<RowGeometry[]> {
  return evalIn(browser, `${RECTS_SCRIPT}(${JSON.stringify(selector)})`);
}

const BOXES_SCRIPT = `((selector) => Array.from(document.querySelectorAll(selector)).slice(0, 40).map((element) => {
  const rect = element.getBoundingClientRect();
  return { x: rect.x, y: rect.y, top: rect.top, right: rect.right, bottom: rect.bottom,
           left: rect.left, width: rect.width, height: rect.height };
}))`;

export function boxesOf(browser: ShotBrowser, selector: string): Promise<Box[]> {
  return evalIn(browser, `${BOXES_SCRIPT}(${JSON.stringify(selector)})`);
}

/** How many rows of the selector sit fully inside the viewport at the given height. */
export function visibleRows(
  browser: ShotBrowser,
  selector: string,
  viewportHeight: number,
): Promise<{ total: number; visible: number }> {
  return evalIn(
    browser,
    `(() => {
      const rows = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
      const fully = rows.filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= ${String(viewportHeight)};
      });
      return { total: rows.length, visible: fully.length };
    })()`,
  );
}

export interface WordBreakReport {
  readonly words: { word: string; present: boolean; lines: number }[];
}

const WORD_BREAKS_SCRIPT = `((words) => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const report = words.map((word) => ({ word, present: false, lines: 0 }));
  let node = walker.nextNode();
  while (node !== null) {
    const text = node.textContent ?? '';
    for (const entry of report) {
      let at = text.indexOf(entry.word);
      while (at !== -1) {
        entry.present = true;
        const range = document.createRange();
        range.setStart(node, at);
        range.setEnd(node, at + entry.word.length);
        const tops = new Set(
          Array.from(range.getClientRects())
            .filter((rect) => rect.width > 0 && rect.height > 0)
            .map((rect) => Math.round(rect.top)),
        );
        entry.lines = Math.max(entry.lines, tops.size);
        at = text.indexOf(entry.word, at + entry.word.length);
      }
    }
    node = walker.nextNode();
  }
  return { words: report };
})`;

/**
 * For each word, the word's Range rects: a word split by letter has its pieces
 * on more than one line, so more than one distinct rect top means a hard break.
 */
export function wordBreaks(
  browser: ShotBrowser,
  words: readonly string[],
): Promise<WordBreakReport> {
  return evalIn(browser, `${WORD_BREAKS_SCRIPT}(${JSON.stringify(words)})`);
}

const CLS_INSTALL = `(() => {
  if (window.__clsEntries) return 'already';
  window.__clsEntries = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) window.__clsEntries.push({ value: entry.value, time: entry.startTime });
    }
  }).observe({ type: 'layout-shift', buffered: true });
  return 'installed';
})()`;

const CLS_READ = `(() => {
  const entries = window.__clsEntries ?? [];
  const total = entries.reduce((sum, entry) => sum + entry.value, 0);
  return { score: Math.round(total * 1000) / 1000, shifts: entries.length };
})()`;

export interface ClsReport {
  readonly score: number;
  readonly shifts: number;
}

/**
 * Cumulative Layout Shift of the finished load: the buffered observer replays
 * every shift since navigation start, then one settle wait catches late ones.
 */
export async function measureCls(browser: ShotBrowser, settleMs: number): Promise<ClsReport> {
  await evalIn(browser, CLS_INSTALL);
  await new Promise((resolve) => setTimeout(resolve, settleMs));
  return evalIn(browser, CLS_READ);
}

export interface ButtonVisibility {
  readonly found: boolean;
  readonly visible: boolean;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

const BUTTON_VISIBLE_SCRIPT = String.raw`((wanted) => {
  const button = Array.from(document.querySelectorAll('button, a')).find(
    (element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim().includes(wanted),
  );
  if (!button) return { found: false, visible: false, left: -1, right: -1, top: -1 };
  const rect = button.getBoundingClientRect();
  const visible = rect.width > 0 && rect.height > 0 &&
    rect.left >= 0 && rect.right <= window.innerWidth + 1 &&
    rect.top >= 0 && rect.bottom <= window.innerHeight + 1;
  return { found: true, visible, left: Math.round(rect.left), right: Math.round(rect.right), top: Math.round(rect.top) };
})`;

/** Viewport-side state of a control by its exact text; used for the 320px row. */
export function buttonInViewport(browser: ShotBrowser, text: string): Promise<ButtonVisibility> {
  return evalIn(browser, `${BUTTON_VISIBLE_SCRIPT}(${JSON.stringify(text)})`);
}

/** Any text on the page, whitespace collapsed: for "is the phrase on screen" checks. */
export function bodyText(browser: ShotBrowser): Promise<string> {
  return evalIn(browser, String.raw`document.body.innerText.replace(/\s+/g, ' ')`);
}

const LONG_WORD_SCRIPT = `((word) => {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node !== null) {
    if ((node.textContent ?? '').includes(word)) {
      let element = node.parentElement;
      while (element !== null) {
        const style = getComputedStyle(element);
        if ((style.overflowX !== 'visible' || style.textOverflow === 'ellipsis') &&
            element.scrollWidth > element.clientWidth + 1) {
          const tag = element.tagName + ':' + (element.getAttribute('aria-label') ?? element.className);
          return { present: true, clipped: true, holder: tag.slice(0, 60) };
        }
        element = element.parentElement;
      }
      return { present: true, clipped: false, holder: '' };
    }
    node = walker.nextNode();
  }
  return { present: false, clipped: false, holder: '' };
})`;

export interface LongWordProbe {
  readonly present: boolean;
  readonly clipped: boolean;
  readonly holder: string;
}

/** Is the long word on screen, and is any of its holders cutting it off? */
export function probeLongWord(browser: ShotBrowser, word: string): Promise<LongWordProbe> {
  return evalIn(browser, `${LONG_WORD_SCRIPT}(${JSON.stringify(word)})`);
}

/** The longest Cyrillic words actually rendered, for the letter-break probe. */
export function longestWords(text: string, minChars: number, limit: number): string[] {
  const words = text
    .split(/[^А-Яа-яЁё-]+/u) // allow-cyrillic: the Cyrillic class is the subject
    .map((word) => word.replaceAll("-", ""))
    .filter((word) => word.length >= minChars);
  return [...new Set(words)].toSorted((left, right) => right.length - left.length).slice(0, limit);
}

const SUMMARY_LIMIT = 5;

export interface A11yReport {
  readonly violations: number;
  readonly summary: string;
}

function summarize(violations: unknown[]): string {
  return JSON.stringify(
    violations
      .slice(0, SUMMARY_LIMIT)
      .map((violation: unknown) =>
        isRecord(violation)
          ? { id: violation.id, impact: violation.impact, nodes: violation.nodeCount }
          : violation,
      ),
  );
}

/** axe-core over the current screen; the count, never an exception, is the measurement. */
export async function auditA11y(browser: ShotBrowser): Promise<A11yReport> {
  const data = await browser.run(["a11y"]);
  const direct = Array.isArray(data.violations) ? data.violations : undefined;
  const result = isRecord(data.result) ? data.result : undefined;
  const violations = direct ?? (Array.isArray(result?.violations) ? result.violations : undefined);
  assert(
    violations !== undefined,
    `axe-core returned no violations list: ${Object.keys(data).join(", ")}`,
  );
  return { violations: violations.length, summary: summarize(violations) };
}

export interface FocusStop {
  readonly tag: string;
  readonly name: string;
  readonly focusVisible: boolean;
  readonly ring: boolean;
  readonly guidedStep: string;
}

const FOCUS_STOP_SCRIPT = String.raw`(() => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const style = getComputedStyle(el);
  const outline = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
  const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
  return {
    tag: el.tagName.toLowerCase(),
    name: ((el.getAttribute('aria-label') ?? '') + ' ' + (el.textContent ?? ''))
      .replace(/\s+/g, ' ').trim().slice(0, 40),
    focusVisible: el.matches(':focus-visible'),
    ring: outline || shadow,
    guidedStep: el.getAttribute('data-guided-step') ?? '',
  };
})()`;

/** The focused element with its painted ring; null while focus sits on the body. */
export function focusStop(browser: ShotBrowser): Promise<FocusStop | null> {
  return evalIn<FocusStop | null>(browser, FOCUS_STOP_SCRIPT);
}

const CLIPPED_LABELS_SCRIPT = String.raw`(() => {
  const out = [];
  for (const element of document.querySelectorAll('button, a, label')) {
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text === '' || element.clientWidth <= 0) continue;
    if (element.scrollWidth > element.clientWidth + 1) out.push(text.slice(0, 40));
  }
  return [...new Set(out)].slice(0, 20);
})()`;

/** Control labels cut off horizontally on the current screen. */
export function clippedLabels(browser: ShotBrowser): Promise<string[]> {
  return evalIn<string[]>(browser, CLIPPED_LABELS_SCRIPT);
}

const FIRST_ROW_SCRIPT = `((selector) => {
  const rows = document.querySelectorAll(selector);
  const first = rows[0];
  if (!first) return { total: rows.length, top: -1, bottom: -1, viewport: window.innerHeight };
  const rect = first.getBoundingClientRect();
  return { total: rows.length, top: Math.round(rect.top), bottom: Math.round(rect.bottom),
           viewport: window.innerHeight };
})`;

export interface FirstRow {
  readonly total: number;
  readonly top: number;
  readonly bottom: number;
  readonly viewport: number;
}

/** Geometry of the first row of the selector: does it fit above the fold. */
export function firstRowGeometry(browser: ShotBrowser, selector: string): Promise<FirstRow> {
  return evalIn<FirstRow>(browser, `${FIRST_ROW_SCRIPT}(${JSON.stringify(selector)})`);
}
