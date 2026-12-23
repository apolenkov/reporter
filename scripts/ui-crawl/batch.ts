/** Presses a series of controls inside the page: one browser call for many presses. */
import { DOM_GRACE_MS, MAX_QUIET_MS, QUIET_MS, RETURN_WAIT_MS } from "./constants.ts";
import type { Browser } from "./crawl/driver.ts";
import { pageProbeScript, type ProbedControl, SIGNATURE_ONLY } from "./pairwise/probe.ts";
import { SELECT_ASSIGNMENT } from "./report/select-script.ts";
import { VISIBILITY_SCRIPT } from "./states/visibility.ts";

export type PressLog = Readonly<{ kind: string; detail: string }>;

export type PressResult = Readonly<{
  /** Index into the submitted list. */
  n: number;
  status: "ok" | "gone" | "obstructed" | "stale" | "invisible";
  reason?: string;
  before: string;
  after: string;
  urlChanged: boolean;
  /** Time the page kept changing after the press (DOM mutations or requests). */
  ms: number;
  /** Longest main-thread task during the press, null when the browser has no longtask timing. */
  blockedMs: number | null;
  logs: readonly PressLog[];
}>;

export type BatchOutcome = Readonly<{
  results: readonly PressResult[];
  /** True when the run ended early on a visible change, a navigation or the time budget. */
  stopped: boolean;
  /** tRPC requests the page made during the run, or null after an unmeasured failure. */
  req: number | null;
  /** Time spent inside the page script. */
  took: number;
  /** A failed evidence write returned with its completed rows. */
  error?: string;
}>;

/** Installs console, error, fetch and XHR listeners once per document and tracks page activity. */
const HOOKS = `(() => {
  if (window.__crawl2) return window.__crawl2;
  // A "leave this page?" prompt (an open reply form) blocks reload and every later browser call.
  const listen = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) { return type === 'beforeunload' ? undefined : listen.call(this, type, ...rest); };
  Object.defineProperty(window, 'onbeforeunload', {get: () => null, set: () => {}, configurable: true});
  const S = {logs: [], inflight: 0, last: performance.now(), net: performance.now(), longTasks: [], longStart: null, longObserver: null, longSupported: false, req: 0};
  const push = (kind, detail) => S.logs.push({kind, detail: String(detail).slice(0, 300)});
  const touch = () => { S.last = performance.now(); };
  const touchNet = () => { S.net = S.last = performance.now(); };
  for (const level of ['error', 'warn']) {
    const original = console[level].bind(console);
    console[level] = (...args) => { push('console-' + level, args.map(String).join(' ')); original(...args); };
  }
  addEventListener('error', (e) => push('page-error', e.message || 'resource failed: ' + (e.target?.src ?? e.target?.href ?? e.target?.tagName)), true);
  // Rejections the fetch wrapper already reported must not surface a second time.
  const reportedRejections = new WeakSet();
  addEventListener('unhandledrejection', (e) => { if (e.reason !== null && typeof e.reason === 'object' && reportedRejections.has(e.reason)) return; push('page-error', 'unhandled rejection: ' + (e.reason?.message ?? e.reason)); });
  const failed = (status, method, url) => { push('network', status + ' ' + method + ' ' + url); if (status >= 400) push(status === 429 ? 'rate-limited' : 'http-error', status + ' ' + method + ' ' + url); };
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    S.inflight++; touchNet();
    try {
      const response = await nativeFetch(input, init);
      failed(response.status, init?.method ?? input?.method ?? 'GET', input?.url ?? input);
      return response;
    } catch (error) {
      if (error?.name !== 'AbortError') {
        push('page-error', 'fetch failed: ' + (init?.method ?? input?.method ?? 'GET') + ' ' + String(input?.url ?? input).split(/[?#]/)[0]);
        if (typeof error === 'object' && error !== null) reportedRejections.add(error);
      }
      throw error;
    } finally { S.inflight--; touchNet(); }
  };
  const open = XMLHttpRequest.prototype.open;
  const requests = new WeakMap();
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    const previous = requests.get(this);
    if (!requests.has(this)) {
      // shortcut: earlier capture listeners can precede these observers; revisit if a caller uses them.
      this.addEventListener('loadstart', () => {
        const request = requests.get(this);
        if (!request || request.active) return;
        request.active = true;
        S.inflight++; touchNet();
      }, true);
      this.addEventListener('readystatechange', () => {
        const request = requests.get(this);
        if (this.readyState !== XMLHttpRequest.DONE || !request?.active) return;
        request.active = false; S.inflight--; touchNet();
        failed(this.status, request.method, request.url);
      }, true);
    }
    // Native open dispatches OPENED synchronously; its handlers may open or send another request.
    const candidate = {method, url, active: false}; requests.set(this, candidate);
    try {
      const result = open.call(this, method, url, ...rest);
      if (previous?.active) {
        previous.active = false; S.inflight--; touchNet();
      }
      return result;
    } catch (error) {
      if (requests.get(this) === candidate) requests.set(this, previous ?? null);
      throw error;
    }
  };
  new MutationObserver(touch).observe(document, {subtree: true, childList: true, attributes: true, characterData: true});
  new PerformanceObserver((l) => { touchNet(); for (const e of l.getEntries()) if (e.name.includes('/trpc/')) S.req++; }).observe({type: 'resource', buffered: true});
  try { S.longObserver = new PerformanceObserver((l) => { if (S.longStart !== null) S.longTasks.push(...l.getEntries()); }); S.longObserver.observe({type: 'longtask'}); S.longSupported = true; } catch { /* unsupported: blockedMs is reported as null */ }
  return (window.__crawl2 = S);
})()`;

/**
 * Resolves once no request is in flight and the page was still for QUIET_MS. A page that keeps
 * mutating on its own (animation, ticking clock) is given DOM_GRACE_MS after the last request.
 */
const QUIET = `(S, maxMs) => new Promise((resolve) => {
  const t0 = performance.now();
  const tick = () => {
    const now = performance.now();
    const still = now - S.last >= ${QUIET_MS} || now - S.net >= ${DOM_GRACE_MS};
    if ((S.inflight === 0 && still && now - S.net >= ${QUIET_MS}) || now - t0 > maxMs) resolve();
    else setTimeout(tick, 15);
  };
  tick();
})`;

/**
 * Resolves true as soon as `test()` holds, driven by DOM mutations, or false after `ms`.
 * A page that is still returning from a reload or a dismissed surface is waited for, not skipped.
 */
export const UNTIL = `(test, ms) => new Promise((resolve) => {
  if (test()) return resolve(true);
  const done = (ok) => { observer.disconnect(); clearTimeout(timer); resolve(ok); };
  const observer = new MutationObserver(() => { if (test()) done(true); });
  const timer = setTimeout(() => done(false), ms);
  observer.observe(document, {subtree: true, childList: true, attributes: true, characterData: true});
})`;

const PRESS = `(el, alternative) => {
  if (alternative !== undefined) {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, alternative);
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
    return;
  }
  const r = el.getBoundingClientRect();
  const init = {bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window};
  el.dispatchEvent(new PointerEvent('pointerdown', init));
  el.dispatchEvent(new MouseEvent('mousedown', init));
  el.focus?.();
  el.dispatchEvent(new PointerEvent('pointerup', init));
  el.dispatchEvent(new MouseEvent('mouseup', init));
  el.click();
}`;

/** Script for one batch of presses; stops at the first visible change so the caller can look at it. */
type BatchOptions = Readonly<{
  budgetMs: number;
  maxQuietMs: number;
  mode: "quick" | "full";
}>;

type BatchItem = Readonly<{ selector: string; tag: string; alternative?: string }>;

/** Page-side helpers, the items and the sessionStorage checkpoint shared by every loop step. */
const batchSetup = (items: readonly BatchItem[]): string => `  const S = ${HOOKS};
  const quiet = ${QUIET};
  const press = ${PRESS};
  const selectAssignment = ${SELECT_ASSIGNMENT};
  const until = ${UNTIL};
  const state = () => ${SIGNATURE_ONLY};
  const items = ${JSON.stringify(items)};
  const results = [];
  S.req = 0;
  const started = performance.now();
  const keep = () => {
    try { sessionStorage.setItem('__crawlRes', JSON.stringify(results)); }
    catch (error) {
      return {results, stopped: true, req: null, took: Math.round(performance.now() - started),
        error: 'sessionStorage: ' + (error?.name ? error.name + ': ' : '') + (error?.message ?? String(error))};
    }
    return null;
  };
  const initialFailure = keep();
  if (initialFailure) return initialFailure;
  const { isVisibleAndReachable, covered } = ${VISIBILITY_SCRIPT};
  let waitedOut = false;`;

/** Page-side loop step: finds the control and records why it cannot be pressed. */
const locateControl = (
  mode: BatchOptions["mode"],
): string => `    let el = document.querySelector(items[n].selector);
    // a control missing because the page is still coming back is waited for; after one wait that ran out the rest are gone for good
    if (!el && !waitedOut) {
      waitedOut = !(await until(() => !!document.querySelector(items[n].selector), ${RETURN_WAIT_MS}));
      el = document.querySelector(items[n].selector);
    }
    const base = {n, before: '', after: '', urlChanged: false, ms: 0, blockedMs: 0, logs: []};
    if (!el) { results.push({...base, status: 'gone'}); const failure = keep(); if (failure) return failure; continue; }
    let alternative = items[n].alternative;
    if (items[n].tag === 'select') {
      const assignment = selectAssignment(el, items[n], ${JSON.stringify(mode)});
      if (assignment.reason) {results.push({...base, status: 'stale', reason: assignment.reason}); const failure = keep(); if (failure) return failure; continue;}
      alternative = assignment.value;
    }
    el.scrollIntoView?.({block: 'nearest'});
    if (!isVisibleAndReachable(el)) { results.push({...base, status: 'invisible'}); const failure = keep(); if (failure) return failure; continue; }
    if (items[n].alternative === undefined && covered(el)) { results.push({...base, status: 'obstructed'}); const failure = keep(); if (failure) return failure; continue; }`;

/** Page-side loop step: presses the control, measures the effect and decides whether to stop. */
const pressAndMeasure = ({
  maxQuietMs,
  budgetMs,
}: BatchOptions): string => `    S.logs = []; S.longTasks = []; S.longObserver?.takeRecords();
    const before = state();
    const url = location.href;
    const t0 = performance.now();
    S.last = t0; S.longStart = t0;
    press(el, alternative);
    await quiet(S, ${maxQuietMs});
    const finished = performance.now();
    if (globalThis.scheduler?.yield) await scheduler.yield();
    else await new Promise((resolve) => setTimeout(resolve, 0));
    S.longTasks.push(...(S.longObserver?.takeRecords() ?? []));
    const relevant = S.longTasks.filter((e) => e.startTime < finished && e.startTime + e.duration > t0);
    const blockedMs = S.longSupported ? Math.round(Math.max(0, ...relevant.map((e) => e.duration))) : null;
    S.longStart = null; S.longTasks = [];
    const after = state();
    const urlChanged = location.href !== url;
    results.push({...base, status: 'ok', before, after, urlChanged, ms: Math.round(Math.min(S.last, Math.max(S.net, t0) + ${DOM_GRACE_MS}) - t0), blockedMs, logs: S.logs});
    const persistenceFailure = keep();
    if (persistenceFailure) return persistenceFailure;
    if (after !== before || urlChanged || performance.now() - started > ${budgetMs}) return {results, stopped: n + 1 < items.length || after !== before || urlChanged, req: S.req, took: Math.round(performance.now() - started)};`;

function batchScript(items: readonly BatchItem[], options: BatchOptions): string {
  return `(async () => {
${batchSetup(items)}
  for (let n = 0; n < items.length; n++) {
${locateControl(options.mode)}
${pressAndMeasure(options)}
  }
  return {results, stopped: false, req: S.req, took: Math.round(performance.now() - started)};
})()`;
}

/** Presses `controls` in order inside the page; see {@link batchScript}. */
export function pressBatch(
  browser: Browser,
  controls: readonly ProbedControl[],
  options: BatchOptions,
): BatchOutcome {
  const items = controls.map((c) =>
    c.tag === "select" && c.alternatives[0] !== undefined
      ? { selector: c.selector, tag: c.tag, alternative: c.alternatives[0] }
      : { selector: c.selector, tag: c.tag },
  );
  return browser.evaluate(batchScript(items, options)) as BatchOutcome;
}

/** Presses one control again (undoes an expander or a toggle) and returns the quiet state signature. */
export function repress(browser: Browser, control: ProbedControl): string {
  return String(
    browser.evaluate(`(async () => {
  const S = ${HOOKS};
  const expected = ${JSON.stringify(control)};
  const live = ${pageProbeScript(false)}.controls.find((c) => c.selector === expected.selector);
  const el = document.querySelector(expected.selector);
  if (el && live && expected.name && live.name === expected.name && live.tag === expected.tag && live.role === expected.role && !live.disabled) {
    el.scrollIntoView?.({block: 'nearest', inline: 'nearest'});
    const r = el.getBoundingClientRect();
    const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    const hit = left < right && top < bottom ? document.elementFromPoint((left + right) / 2, (top + bottom) / 2) : null;
    if (hit && (hit === el || el.contains(hit) || hit.contains(el) || hit.closest('label')?.control === el)) (${PRESS})(el);
  }
  await (${QUIET})(S, ${MAX_QUIET_MS});
  return ${SIGNATURE_ONLY};
})()`),
  );
}

/**
 * Escape sent from inside the page, then the quiet state signature. The CLI's own Escape key press
 * can leave the browser unresponsive for every later call (seen after a details toggle).
 */
export function escapeState(browser: Browser): string {
  return String(
    browser.evaluate(`(async () => {
  const S = ${HOOKS};
  for (const type of ['keydown', 'keyup'])
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, {key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true}));
  await (${QUIET})(S, ${MAX_QUIET_MS});
  return ${SIGNATURE_ONLY};
})()`),
  );
}

/** tRPC requests since the last call (counted from page load, so a fresh document reports its own). */
export function takeRequests(browser: Browser): number {
  return Number(
    browser.evaluate(`(() => { const S = ${HOOKS}; const n = S.req; S.req = 0; return n; })()`),
  );
}

/** Script: wait for the page to go quiet, then return its state signature. */
const QUIET_STATE = `(async () => { const S = ${HOOKS}; await (${QUIET})(S, ${MAX_QUIET_MS}); return ${SIGNATURE_ONLY}; })()`;

export function quietState(browser: Browser): string {
  return String(browser.evaluate(QUIET_STATE));
}

/** Results a batch stored before its browser call failed (navigation, timeout). */
export function recoverResults(browser: Browser): Readonly<{
  results: readonly PressResult[];
  error: unknown;
}> {
  try {
    const raw = browser.evaluate("sessionStorage.getItem('__crawlRes') ?? '[]'");
    return { results: JSON.parse(String(raw)) as PressResult[], error: null };
  } catch (error) {
    return { results: [], error };
  }
}

/** Waits, driven by DOM mutations, until the page state equals `baseline` or `ms` pass; returns the state seen last. */
export function waitForState(browser: Browser, baseline: string, ms = RETURN_WAIT_MS): string {
  return String(
    browser.evaluate(`(async () => {
  const S = ${HOOKS};
  const state = () => ${SIGNATURE_ONLY};
  await (${UNTIL})(() => state() === ${JSON.stringify(baseline)}, ${ms});
  await (${QUIET})(S, ${MAX_QUIET_MS});
  return state();
})()`),
  );
}
