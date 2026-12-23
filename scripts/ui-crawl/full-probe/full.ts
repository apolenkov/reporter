import { SLOW_LOAD_MS } from "../constants.ts";
import { pageCoverage } from "../coverage.ts";
import { fullFamilyKey, fullPageKey } from "../crawl/full-plan.ts";
import { sameOrigin } from "../pairwise/policy.ts";
import { settle } from "../pairwise/press.ts";
import type { PageRecord } from "../states/types.ts";
import { type FullProbe, readFullProbe } from "./full-probe.ts";
import { type FullSession, rebaseAfterWrite } from "./full-session.ts";
import { walkFrame } from "./full-walk.ts";
import { add, type Ctx, drainLogs, type Place } from "./logs.ts";
import { retryPage } from "./page-retry.ts";

/** How many times one page may restart from a written baseline. */
const MAX_REBASES = 6;
const INTERNAL = /\/(api|auth|monitoring|print)\b|logout|sign-?out/i;

type Visit = Readonly<{ record: PageRecord; links: readonly string[] }>;

function completionStatus(failed: boolean, limited: boolean): "error" | "limited" | "complete" {
  if (failed) return "error";
  if (limited) return "limited";
  return "complete";
}

function slug(key: string): string {
  return key.replaceAll(/[^a-z0-9]+/gi, "-").replaceAll(/^-|-$/g, "") || "root";
}

/** The page a session walks and the prefix of its screenshot names. */
interface SessionPage {
  readonly tag: string;
  readonly home: FullSession["home"];
}

function sessionFor(ctx: Ctx, axeSource: string, { tag, home }: SessionPage): FullSession {
  return {
    ctx,
    home,
    axeSource,
    tag,
    steps: [],
    states: [],
    pairs: [],
    links: new Set(),
    visited: new Set(),
    representatives: new Map(),
    done: new Set(),
    probeCache: null,
    presses: 0,
    limited: false,
    aborted: false,
    mutated: false,
    axeViolations: 0,
    geometryIssues: 0,
  };
}

interface PageLoad {
  readonly key: string;
  readonly loadMs: number;
}

function emptyRecord(ctx: Ctx, url: string, { key, loadMs }: PageLoad): PageRecord {
  return {
    url,
    key,
    loadMs,
    shot: null,
    controlsFound: 0,
    axeViolations: 0,
    geometryIssues: 0,
    steps: [],
    state: ctx.config.state,
    completion: "error",
  };
}

/** A write restarts the walk from the reloaded page; the controls already finished are not repeated. */
function walkRebasing(session: FullSession, probe: FullProbe): void {
  let current = probe;
  for (let rebased = 0; rebased <= MAX_REBASES; rebased += 1) {
    walkFrame(session, {
      probe: current,
      path: [],
      depth: 0,
      known: new Set(),
    });
    if (session.aborted || !session.mutated) return;
    current = rebaseAfterWrite(session);
  }
  Object.assign(session, { limited: true });
}

/** The page to open, its number in the run and the page keys already walked (a redirect can land on one of them). */
type Target = Readonly<{
  url: string;
  index: number;
  seen: ReadonlySet<string>;
}>;

/** A page that loaded and was probed, under the key of its final URL. */
interface OpenedPage extends PageLoad {
  readonly url: string;
  readonly probe: FullProbe;
}

/** Records what the load itself produced, before any control is pressed. */
function reportLoad(ctx: Ctx, place: Place, loadMs: number): void {
  drainLogs(ctx, place);
  if (loadMs > SLOW_LOAD_MS)
    add(ctx, place, {
      severity: "low",
      kind: "slow-load",
      detail: `${loadMs} ms`,
    });
}

function lostSession(ctx: Ctx, { url, key, loadMs }: OpenedPage): Visit {
  add(
    ctx,
    { page: key, shot: null },
    {
      severity: "high",
      kind: "session-lost",
      detail: `${url} redirected to sign-in`,
    },
  );
  return { record: emptyRecord(ctx, url, { key, loadMs }), links: [] };
}

function walkedRecord(session: FullSession, { url, key, loadMs, probe }: OpenedPage): PageRecord {
  const first = session.states[0];
  const counts = pageCoverage(session.steps);
  const failed = session.aborted || counts.errors > 0;
  return {
    url,
    key,
    loadMs,
    shot: first?.shot ?? null,
    controlsFound: probe.controls.length,
    axeViolations: session.axeViolations,
    geometryIssues: session.geometryIssues,
    steps: session.steps,
    state: session.ctx.config.state,
    coverage: counts,
    states: session.states,
    pairwise: session.pairs,
    completion: completionStatus(failed, session.limited),
  };
}

function visitFullPage(ctx: Ctx, { url, index, seen }: Target, axeSource: string): Visit | null {
  const loadMs = settle(ctx, url, "visit");
  const probe = readFullProbe(ctx.browser);
  const key = fullPageKey(probe.url);
  if (seen.has(key)) return null;
  const tag = `${String(index).padStart(2, "0")}-${slug(key)}`;
  reportLoad(ctx, { page: key, shot: `${tag}-s0.png` }, loadMs);
  const opened = { url, key, loadMs, probe };
  if (new URL(probe.url).pathname === "/" && new URL(url).pathname !== "/")
    return lostSession(ctx, opened);
  const session = sessionFor(ctx, axeSource, { tag, home: { key, url: probe.url, probe } });
  walkRebasing(session, probe);
  const record = walkedRecord(session, opened);
  return { record, links: [...session.links] };
}

/** A failed browser call gets the page one more try after signing in again; a second failure is recorded and the walk goes on. */
function visitWithRecovery(ctx: Ctx, target: Target, axeSource: string): Visit | null {
  const result = retryPage(ctx, () => visitFullPage(ctx, target, axeSource));
  if (result.ok) return result.value;
  const { detail } = result;
  const { url } = target;
  const key = fullPageKey(url);
  add(
    ctx,
    { page: key, shot: null },
    {
      severity: "high",
      kind: "page-aborted",
      detail,
    },
  );
  return { record: emptyRecord(ctx, url, { key, loadMs: 0 }), links: [] };
}

/** Same-origin page links of an unseen family; the synthetic pass writes, so it stays on the prepared entrypoints. */
function newLinks(ctx: Ctx, links: readonly string[], seenFamily: Set<string>): readonly string[] {
  if (ctx.config.allowSynthetic) return [];
  const fresh: string[] = [];
  for (const link of links) {
    const family = fullFamilyKey(link);
    if (
      sameOrigin(link, ctx.config.url) &&
      !INTERNAL.test(new URL(link).pathname) &&
      !seenFamily.has(family)
    ) {
      seenFamily.add(family);
      fresh.push(link);
    }
  }
  return fresh;
}

/**
 * Walks the prepared entrypoints, then every page family they link to (record ids collapse into one
 * representative, query views such as admin tabs stay separate), recursing into each page's surfaces.
 */
interface FullPageWalk {
  readonly ctx: Ctx;
  readonly axeSource: string;
  readonly pages: PageRecord[];
  readonly walked: Set<string>;
  readonly queue: string[];
  readonly seenFamily: Set<string>;
}

function visitPage(walk: FullPageWalk, url: string): boolean {
  const { ctx, axeSource, pages, walked, queue, seenFamily } = walk;
  const visit = visitWithRecovery(ctx, { url, index: pages.length, seen: walked }, axeSource);
  if (!visit) return false;
  const { record, links } = visit;
  walked.add(record.key);
  pages.push(record);
  console.error(
    `[${ctx.role.name}@${ctx.width}] ${record.key}: ${record.completion ?? "?"}, ${record.states?.length ?? 0} states, ${record.steps.length} controls`,
  );
  if (record.key === "/") return true;
  queue.push(...newLinks(ctx, links, seenFamily));
  return false;
}

function visitRequestedPage(walk: FullPageWalk, url: string, requested: Set<string>): boolean {
  const exact = fullPageKey(url);
  if (requested.has(exact)) return false;
  requested.add(exact);
  walk.seenFamily.add(fullFamilyKey(url));
  return visitPage(walk, url);
}

export function crawlFullPages(
  ctx: Ctx,
  landing: string,
  axeSource: string,
): readonly PageRecord[] {
  const entries = ctx.config.entrypoints.map((path) => new URL(path, ctx.config.url).href);
  const walk: FullPageWalk = {
    ctx,
    axeSource,
    pages: [],
    walked: new Set<string>(),
    queue: entries.length > 0 ? [...entries] : [landing],
    seenFamily: new Set<string>(entries.map(fullFamilyKey)),
  };
  const requested = new Set<string>();
  for (
    let url = walk.queue.shift();
    url !== undefined && walk.pages.length < ctx.config.maxPages;
    url = walk.queue.shift()
  ) {
    if (visitRequestedPage(walk, url, requested)) break;
  }
  return walk.pages;
}
