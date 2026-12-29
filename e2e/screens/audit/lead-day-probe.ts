// Page-side reading for the lead-day run: the anchor snapshot taken around
// every action, the pointer hover probe, the autosave wait and the viewport
// opener. The pressed control is marked by attribute first, so the same node
// is read before and after even when its label changes under the click.
import { command } from "../../lead-form/browser.js";
import { SAVE_STATUS } from "../../lead-form/tests/circle/ru-labels.js";
import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { pageValue } from "../../setup/environment/page-value.js";
import { DAY } from "./lead-day-labels.js";

const WAIT_TIMEOUT_MS = 30_000;
const DIRTY_WAIT_MS = 3000;
const PERCENT_SCALE = 100;

export interface Rect {
  readonly top: number;
  readonly left: number;
}

export interface Anchors {
  readonly field: Rect | null;
  readonly button: Rect | null;
  readonly header: Rect | null;
  readonly tabs: Rect | null;
  readonly focus: string;
  readonly scrollY: number;
  readonly reportScroll: number;
  readonly hiddenButtons: number;
  readonly hiddenNames: string;
  readonly headerOpacity: number | null;
}

const SHELL_READY =
  "Boolean(document.querySelector('[data-testid=nav-identity]'))" +
  " && Boolean(document.querySelector('main')?.textContent.trim())" +
  " && !document.querySelector('main :is(.skeleton, .animate-pulse)')";

/** One page-side script reads every anchor the run measures around an action. */
const ANCHORS_SCRIPT = String.raw`(label => {
  const rect = (el) => {
    if (!(el instanceof Element)) return null;
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left };
  };
  const active = document.activeElement;
  const typed = active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement;
  const field = label === null
    ? (typed ? active : document.querySelector('main textarea'))
    : Array.from(document.querySelectorAll('main textarea, main input'))
        .find((el) => el.getAttribute('aria-label') === label && el.getClientRects().length);
  const card = document.querySelector('main article');
  const header = card === null ? null : card.querySelector('[data-unit-collapse]');
  const tabs = document.querySelector(${pageValue(`nav[aria-label=${JSON.stringify(DAY.tabsLabel)}]`)});
  const probe = document.querySelector('[data-lead-day-probe]');
  const focus = active === null || active === document.body || active === document.documentElement
    ? "page"
    : ((active.getAttribute('aria-label') ?? active.textContent ?? '')
        .replace(/\s+/g, ' ').trim().slice(0, 60) || active.tagName.toLowerCase());
  const hidden = (el) => {
    const style = getComputedStyle(el);
    return Number.parseFloat(style.opacity) < 0.99 || style.visibility !== 'visible';
  };
  const buttons = card === null ? [] : Array.from(card.querySelectorAll('button'));
  const hiddenOnHover = buttons.filter(hidden);
  return {
    field: rect(field),
    button: rect(probe),
    header: rect(header),
    tabs: rect(tabs),
    focus,
    scrollY: Math.round(window.scrollY),
    reportScroll: document.querySelector('[data-testid=lead-completion-scrollport]')?.scrollTop ?? 0,
    hiddenButtons: hiddenOnHover.length,
    hiddenNames: hiddenOnHover
      .map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? b.tagName).trim().slice(0, 40))
      .join(' · ')
      .slice(0, 180),
    headerOpacity: header === null
      ? null
      : Math.round(Number.parseFloat(getComputedStyle(header).opacity) * 100) / 100,
  };
})`;

export const anchors = (fieldLabel?: string): Promise<Anchors> =>
  command(["eval", `${ANCHORS_SCRIPT}(${pageValue(fieldLabel ?? null)})`]).then(
    (data) => data.result as Anchors,
  );

/** Names the control the next press will hit, so before and after read one node. */
export async function markProbe(css: string): Promise<void> {
  await command([
    "eval",
    `(() => {
      document.querySelectorAll('[data-lead-day-probe]').forEach((el) => el.removeAttribute('data-lead-day-probe'));
      document.querySelector(${pageValue(css)})?.setAttribute('data-lead-day-probe', '1');
    })()`,
  ]);
}

export async function waitFn(script: string, timeoutMs = WAIT_TIMEOUT_MS): Promise<void> {
  await command(["wait", "--fn", script, "--timeout", String(timeoutMs)]);
}

/** Opens a path on the running app and waits for the loaded shell. */
export async function open(path: string): Promise<void> {
  await command(["open", new URL(path, E2E_BASE_URL).href]);
  await waitFn(SHELL_READY);
}

/** Points the pointer at the first card header, reads the reveal, moves away. */
export async function hoverCard(after: Anchors): Promise<Anchors | null> {
  if (after.header === null) return null;
  await command(["hover", "main article [data-unit-collapse]"]);
  const hovered = await anchors();
  await command(["hover", "body"]);
  return hovered;
}

export const px = (value: number): string => value.toFixed(1);

export const roundPercent = (value: number): number =>
  Math.round(value * PERCENT_SCALE) / PERCENT_SCALE;

const STATUS_TEXTS = `Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent?.trim() ?? '')`;
const IS_SAVED = `text => ${pageValue(SAVE_STATUS.saved)}.includes(text) || text.startsWith(${pageValue(SAVE_STATUS.savedAtPrefix)})`;
const IS_UNSETTLED = `text => ${pageValue(SAVE_STATUS.unsettled)}.includes(text) || new RegExp(${pageValue(SAVE_STATUS.unsettledCount)}, 'u').test(text)`;

/** Waits for the debounced autosave: first the dirty line, then the saved one. */
export async function waitSaved(): Promise<void> {
  await command(["eval", "window.__leadDaySaveFrom = performance.now()"]);
  await waitFn(
    `${STATUS_TEXTS}.some(${IS_UNSETTLED}) || performance.now() - window.__leadDaySaveFrom > ${String(DIRTY_WAIT_MS)}`,
  );
  await waitFn(
    `(() => { const texts = ${STATUS_TEXTS}; return texts.some(${IS_SAVED}) && !texts.some(${IS_UNSETTLED}); })()`,
  );
}
