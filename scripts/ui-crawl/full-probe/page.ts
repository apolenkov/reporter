import { quietState, UNTIL, waitForState } from "../batch.ts";
import { RETURN_WAIT_MS, SLOW_LOAD_MS } from "../constants.ts";
import { pageKey, sameOrigin } from "../pairwise/policy.ts";
import { settle } from "../pairwise/press.ts";
import {
  axeProbe,
  PAGE_PROBE,
  type PageProbe,
  type ProbedControl,
  SIGNATURE_ONLY,
} from "../pairwise/probe.ts";
import {
  type Counters,
  identity,
  type PageRef,
  planEntries,
  pressEntries,
} from "../report/round.ts";
import { captureScreenshot } from "../report/screenshot.ts";
import type { PageRecord, StepRecord } from "../states/types.ts";
import { add, type Ctx, drainLogs, type Place } from "./logs.ts";
import { retryPage } from "./page-retry.ts";

type AxeViolation = Readonly<{
  id: string;
  impact: string | null;
  help: string;
  nodes: number;
  sample: string;
}>;

interface PageVisitResult {
  readonly record: PageRecord;
  readonly links: readonly string[];
}

const INTERNAL = /\/(api|auth|monitoring|print)\b|logout|sign-?out/i;

function slug(key: string): string {
  return key.replaceAll(/[^a-z0-9]+/gi, "-").replaceAll(/^-|-$/g, "") || "root";
}

function reportAxe(ctx: Ctx, place: Place, axe: readonly AxeViolation[]): void {
  for (const v of axe) {
    const severity = v.impact === "critical" || v.impact === "serious" ? "medium" : "low";
    add(ctx, place, {
      severity,
      kind: `axe-${v.id}`,
      detail: `${v.help} (${v.nodes} nodes, e.g. ${v.sample})`,
    });
  }
}

function reportGeometry(ctx: Ctx, place: Place, geometry: PageProbe["geometry"]): void {
  for (const g of geometry) {
    const severity = g.kind.startsWith("target-under") ? "low" : "medium";
    add(ctx, place, {
      severity,
      kind: g.kind,
      detail: `${g.target}: ${g.detail}`,
    });
  }
}

interface PageAudit {
  readonly probe: PageProbe;
  readonly axeSource: string;
}

/** Returns the number of axe violations. */
function auditPage(ctx: Ctx, place: Place, { probe, axeSource }: PageAudit): number {
  const axe = ctx.browser.evaluate(axeProbe(axeSource)) as readonly AxeViolation[];
  reportAxe(ctx, place, axe);
  reportGeometry(ctx, place, probe.geometry);
  return axe.length;
}

/**
 * Waits, driven by DOM mutations, until every wanted control is on the page (or RETURN_WAIT_MS pass):
 * a page that is still rendering after a reload must not make its controls look gone.
 */
function awaitControls(wanted: readonly string[]): string {
  return `(async () => {
  const read = () => ${PAGE_PROBE};
  const want = ${JSON.stringify(wanted)};
  const complete = () => {
    const ids = new Set(read().controls.map((c) => c.tag + '|' + (c.role ?? '') + '|' + c.name));
    return want.every((w) => ids.has(w));
  };
  await (${UNTIL})(complete, ${RETURN_WAIT_MS});
  return read();
})()`;
}

function liveControls(ctx: Ctx, wanted?: readonly string[]): ReadonlyMap<string, ProbedControl> {
  const probe = ctx.browser.evaluate(wanted ? awaitControls(wanted) : PAGE_PROBE) as PageProbe;
  const live = new Map<string, ProbedControl>();
  for (const c of probe.controls) if (!live.has(identity(c))) live.set(identity(c), c);
  return live;
}

/** The live control to click back: selected on the first visit and no longer selected. */
function lostSelection(
  first: ProbedControl,
  live: ReadonlyMap<string, ProbedControl>,
): ProbedControl | null {
  const now = first.selected ? live.get(identity(first)) : undefined;
  return now && !now.selected ? now : null;
}

/** A press can persist a view mode (tabs, radios) that a reload keeps: click the first-visit selection back. */
function revertSelection(ctx: Ctx, first: PageProbe): ReadonlyMap<string, ProbedControl> {
  const live = liveControls(ctx, first.controls.map(identity));
  let reverted = false;
  for (const c of first.controls) {
    const now = lostSelection(c, live);
    if (now) {
      ctx.browser.batch([["click", now.selector]]);
      quietState(ctx.browser);
      reverted = true;
    }
  }
  return reverted ? liveControls(ctx, first.controls.map(identity)) : live;
}

interface RestoreContext {
  readonly page: PageRef;
  readonly last: StepRecord | undefined;
  readonly baseline: string;
}

function reportRestoreIncomplete(ctx: Ctx, context: RestoreContext, reported: boolean): boolean {
  if (reported) return true;
  if (String(ctx.browser.evaluate(SIGNATURE_ONLY)) === context.baseline) return false;
  add(
    ctx,
    { page: context.page.key, shot: null },
    {
      severity: "low",
      kind: "restore-incomplete",
      detail: `${context.last?.name ?? ""}: the page did not return to its first-visit state; later controls that the page no longer shows are reported as gone`,
    },
  );
  return true;
}

// An Escape that restored the exact state needs no further check; after a reload, wait for the baseline to return, then compare.
function leftBaseline(ctx: Ctx, last: StepRecord | undefined, baseline: string): boolean {
  if (!last?.stateChanged) return false;
  if (last.restoredBy === "escape" || last.restoredBy === "toggle") return false;
  return waitForState(ctx.browser, baseline) !== baseline;
}

function pressAll(ctx: Ctx, page: PageRef, probe: PageProbe): readonly StepRecord[] {
  const counters: Counters = { pressed: 0, families: new Map() };
  const baseline = String(ctx.browser.evaluate(SIGNATURE_ONLY));
  let live: ReadonlyMap<string, ProbedControl> = new Map(
    probe.controls.map((c) => [identity(c), c] as const),
  );
  const steps: StepRecord[] = [];
  let reported = false;
  for (let next = 0; next < probe.controls.length;) {
    const entries = planEntries(ctx, { probe, live, counters }, next);
    const round = pressEntries({ ctx, page, counters }, entries);
    steps.push(...round.steps);
    if (round.aborted) break;
    next = round.next ?? probe.controls.length;
    const last = round.steps.at(-1);
    if (leftBaseline(ctx, last, baseline)) {
      live = revertSelection(ctx, probe);
      // a page that never returns to its first-visit state is an error, not a run of vanished controls
      reported = reportRestoreIncomplete(ctx, { page, last, baseline }, reported);
    }
  }
  return steps;
}

interface Arrival {
  readonly url: string;
  readonly loadMs: number;
}

/** A slow load and a redirect to sign-in are findings of the visit itself. */
function reportArrival(ctx: Ctx, place: Place, { url, loadMs }: Arrival): void {
  if (loadMs > SLOW_LOAD_MS)
    add(ctx, place, { severity: "low", kind: "slow-load", detail: `${loadMs} ms` });
  if (place.page === "/") {
    add(ctx, place, {
      severity: "high",
      kind: "session-lost",
      detail: `${url} redirected to sign-in`,
    });
  }
}

/** The page to open and its number in the run. */
interface PageTarget {
  readonly url: string;
  readonly index: number;
}

function visitPage(ctx: Ctx, { url, index }: PageTarget, axeSource: string): PageVisitResult {
  const tag = `${String(index).padStart(2, "0")}-${slug(pageKey(url))}`;
  const loadMs = settle(ctx, url, "visit");
  const shot = captureScreenshot(ctx, {
    page: pageKey(url),
    filename: `${tag}.png`,
    full: true,
  });
  const probe = ctx.browser.evaluate(PAGE_PROBE) as PageProbe;
  // The final URL decides the key: a redirect to sign-in means the session is gone.
  const key = pageKey(probe.url);
  drainLogs(ctx, { page: key, shot });
  const axeViolations = auditPage(ctx, { page: key, shot }, { probe, axeSource });
  reportArrival(ctx, { page: key, shot }, { url, loadMs });
  const steps = key === "/" ? [] : pressAll(ctx, { key, url: probe.url, tag }, probe);
  const record: PageRecord = {
    url,
    key,
    loadMs,
    shot,
    controlsFound: probe.controls.length,
    axeViolations,
    geometryIssues: probe.geometry.length,
    steps,
  };
  return { record, links: probe.links };
}

/** A browser call that times out gets the page one more try after signing in again; a second failure is recorded and the walk goes on. */
function visitWithRecovery(ctx: Ctx, target: PageTarget, axeSource: string): PageVisitResult {
  const result = retryPage(ctx, () => visitPage(ctx, target, axeSource));
  if (result.ok) return result.value;
  const { detail } = result;
  const { url } = target;
  const key = pageKey(url);
  add(ctx, { page: key, shot: null }, { severity: "high", kind: "page-aborted", detail });
  const record: PageRecord = {
    url,
    key,
    loadMs: 0,
    shot: null,
    controlsFound: 0,
    axeViolations: 0,
    geometryIssues: 0,
    steps: [],
  };
  return { record, links: [] };
}

/** Breadth-first walk over same-origin pages, one visit per page key. */
export function crawlPages(ctx: Ctx, start: string, axeSource: string): readonly PageRecord[] {
  const seen = new Set<string>();
  const queue = [start];
  const pages: PageRecord[] = [];
  const visitQueued = (url: string): boolean => {
    if (seen.has(pageKey(url))) return false;
    seen.add(pageKey(url));
    const { record, links } = visitWithRecovery(ctx, { url, index: pages.length }, axeSource);
    pages.push(record);
    if (record.key === "/") return true;
    const next = links.filter(
      (link) =>
        sameOrigin(link, ctx.config.url) &&
        !INTERNAL.test(new URL(link).pathname) &&
        !seen.has(pageKey(link)),
    );
    queue.push(...next);
    return false;
  };
  for (
    let url = queue.shift();
    url !== undefined && pages.length < ctx.config.maxPages;
    url = queue.shift()
  ) {
    if (visitQueued(url)) break;
  }
  return pages;
}
