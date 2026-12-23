import assert from "node:assert/strict";

import {
  type BatchOutcome,
  escapeState,
  pressBatch,
  type PressLog,
  type PressResult,
  quietState,
  repress,
  takeRequests,
} from "../batch.ts";
import { recoverBatch } from "../batch-recovery.ts";
import {
  BATCH_BUDGET_MS,
  BATCH_COST,
  MAX_QUIET_MS,
  PAGE_LOAD_COST,
  REPRESS_COST,
  SLOW_MS,
  STALL_MS,
} from "../constants.ts";
import { add, type Ctx, type Place } from "../full-probe/logs.ts";
import { captureScreenshot } from "../report/screenshot.ts";
import type { StepRecord } from "../states/types.ts";
import type { ProbedControl } from "./probe.ts";
import { pace, settleRate } from "./rate.ts";

export type Target = Readonly<{ key: string; url: string; shotBase: string }>;

const NO_EFFECT = {
  urlChanged: false,
  stateChanged: false,
  restoredBy: "none",
  responseMs: null,
  shot: null,
} as const;

/** Reason kept in the finding when a hung press carries no textual cause. */
const EMPTY_CAUSE_REASON = "press failed without a message";

/** Another process (or a timed-out CLI call) can restart the browser: that drops the cookie session. */
function signedOut(ctx: Ctx, url: string): boolean {
  const path = String(ctx.browser.evaluate("location.pathname"));
  return path === "/" && new URL(url).pathname !== "/";
}

/** Reload the page or reopen its URL, signing in again if the browser lost its session. */
export function settle(ctx: Ctx, url: string | null, why: SettleReason): number {
  const started = performance.now();
  try {
    return load(ctx, url);
  } finally {
    // the speed profile tells which caller the reload time belongs to
    const key = `settle:${why}`;
    const entry = ctx.browser.profile.get(key) ?? { calls: 0, ms: 0 };
    ctx.browser.profile.set(key, {
      calls: entry.calls + 1,
      ms: entry.ms + performance.now() - started,
    });
  }
}

/** Why a page was reloaded or reopened: the speed profile groups the time by this. */
export type SettleReason = "visit" | "navigate" | "reload" | "hung" | "replay" | "rebase";

function loadCommands(ctx: Ctx, commands: readonly (readonly string[])[]): void {
  const results = ctx.browser.batch(commands);
  assert.ok(
    results.length === commands.length && results.every((result) => result.ok),
    `Page load failed: ${results.find((result) => !result.ok)?.error ?? "missing result"}`,
  );
}

function load(ctx: Ctx, url: string | null): number {
  const reservedAt = pace("trpc", PAGE_LOAD_COST);
  const start = performance.now();
  const load = [url ? ["open", url] : ["reload"], ["wait", "--load", "networkidle"]];
  loadCommands(ctx, load);
  const target = url ?? String(ctx.browser.evaluate("location.href"));
  if (signedOut(ctx, target)) {
    ctx.signIn();
    loadCommands(ctx, [["open", target], ...load.slice(1)]);
  }
  quietState(ctx.browser);
  const loadMs = Math.round(performance.now() - start);
  const actual = takeRequests(ctx.browser);
  settleRate("trpc", reservedAt, { reserved: PAGE_LOAD_COST, actual });
  return loadMs;
}

/** A control and what pressing it produced. */
export interface Press {
  readonly control: ProbedControl;
  readonly result: PressResult;
}

/** Undoes a visible change. Escape is tried first, unless the press navigated. */
function restore(ctx: Ctx, target: Target, { control, result }: Press): StepRecord["restoredBy"] {
  const { before, after } = result;
  const escaped = result.urlChanged ? after : escapeState(ctx.browser);
  const urlChanged = after.split("|")[0] !== before.split("|")[0];
  if (urlChanged) {
    settle(ctx, target.url, "navigate");
    return "navigate";
  }
  if (after === before) return "none";
  if (escaped === before) return "escape";
  // An expander or toggle: pressing it again is cheaper than reloading the page.
  const reservedAt = pace("trpc", REPRESS_COST);
  const again = repress(ctx.browser, control);
  const actual = takeRequests(ctx.browser);
  settleRate("trpc", reservedAt, { reserved: REPRESS_COST, actual });
  if (again === before) return "toggle";
  settle(ctx, null, "reload");
  return "reload";
}

const LOG_SEVERITY: Readonly<Record<string, "high" | "medium" | "low">> = {
  "console-warn": "low",
  "page-error": "high",
};

/** Logs captured during a press and the name of the pressed control. */
interface PressLogs {
  readonly logs: readonly PressLog[];
  readonly name: string;
}

function reportLogs(ctx: Ctx, place: Place, { logs, name }: PressLogs): void {
  for (const log of logs)
    if (log.kind !== "network")
      add(ctx, place, {
        severity: LOG_SEVERITY[log.kind] ?? "medium",
        kind: log.kind,
        detail: `${name}: ${log.detail}`,
      });
}

/** The control a hung press stuck on and the textual cause of the hang. */
interface HungPress {
  readonly control: ProbedControl;
  readonly cause: string;
}

/** A press that never returns (native dialog, stuck navigation): dismiss, reopen the page, move on. */
export function hung(ctx: Ctx, target: Target, { control, cause }: HungPress): StepRecord {
  // An empty first line must not erase the diagnostic: take the first non-blank line.
  const reason = cause.split("\n").find((line) => line.trim() !== "") ?? EMPTY_CAUSE_REASON;
  add(
    ctx,
    { page: target.key, shot: null },
    {
      severity: "medium",
      kind: "press-hung",
      detail: `${control.name}: ${reason}`,
    },
  );
  return {
    name: control.name,
    tag: control.tag,
    ...NO_EFFECT,
    action: "error",
    reason,
  };
}

function reportBatchFailure(ctx: Ctx, target: Target, detail: string): void {
  for (const kind of ["press-batch-failed", "coverage-incomplete"])
    add(
      ctx,
      { page: target.key, shot: null },
      {
        severity: "medium",
        kind,
        detail,
      },
    );
}

type BatchRun = Readonly<{
  outcome: BatchOutcome;
  hungReason: string | null;
  restored: boolean;
}>;

function logSlowBatch(ctx: Ctx, outcome: BatchOutcome, sent: number): void {
  const total = Math.round(performance.now() - sent);
  if (total > STALL_MS)
    console.error(
      `[${ctx.role.name}@${ctx.width}] slow batch: ${total} ms, in page ${outcome.took} ms, ${outcome.results.length} presses`,
    );
}

/** Runs one batch; a failed browser call keeps the presses finished before it and flags the next one as hung. */
export function runBatch(ctx: Ctx, target: Target, controls: readonly ProbedControl[]): BatchRun {
  const reservedAt = pace("trpc", BATCH_COST);
  try {
    const sent = performance.now();
    const outcome = pressBatch(ctx.browser, controls, {
      budgetMs: BATCH_BUDGET_MS,
      maxQuietMs: MAX_QUIET_MS,
      mode: ctx.config.mode,
    });
    if (outcome.error !== undefined) {
      reportBatchFailure(ctx, target, outcome.error);
      return { outcome, hungReason: outcome.error, restored: false };
    }
    if (outcome.req !== null)
      settleRate("trpc", reservedAt, { reserved: BATCH_COST, actual: outcome.req });
    logSlowBatch(ctx, outcome, sent);
    return { outcome, hungReason: null, restored: true };
  } catch (error: unknown) {
    return recoverBatch(ctx, target, {
      primaryError: error,
      restorePage: () => {
        settle(ctx, target.url, "hung");
      },
    });
  }
}

/** Completed evidence retained after failed restoration; no new action is safe on the unknown page. */
export function recoveredPress(ctx: Ctx, target: Target, { control, result }: Press): StepRecord {
  reportLogs(ctx, { page: target.key, shot: null }, { logs: result.logs, name: control.name });
  return {
    name: control.name,
    tag: control.tag,
    ...NO_EFFECT,
    action: result.status === "ok" ? "pressed" : "error",
    reason: result.status === "ok" ? null : (result.reason ?? result.status),
    urlChanged: result.urlChanged,
    stateChanged: result.after !== result.before,
    responseMs: result.status === "ok" ? result.ms : null,
    logs: result.logs,
  };
}

function errorStep(control: ProbedControl, reason: string): StepRecord {
  return { name: control.name, tag: control.tag, ...NO_EFFECT, action: "error", reason };
}

/** The press never landed: the control could not be clicked. */
function clickFailedStep(ctx: Ctx, target: Target, { control, result }: Press): StepRecord {
  const reason =
    result.status === "invisible"
      ? "control is invisible or unreachable"
      : "covered by another element";
  add(
    ctx,
    { page: target.key, shot: null },
    {
      severity: "low",
      kind: "click-failed",
      detail: `${control.name}: ${reason}`,
    },
  );
  return errorStep(control, reason);
}

function reportPressEvidence(ctx: Ctx, place: Place, { control, result }: Press): void {
  reportLogs(ctx, place, { logs: result.logs, name: control.name });
  if (result.ms > SLOW_MS) {
    add(ctx, place, {
      severity: "low",
      kind: "slow-response",
      detail: `${control.name}: ${result.ms} ms`,
    });
  }
}

/** A visible change is photographed, then undone. */
function pressedStep(ctx: Ctx, target: Target, press: Press): StepRecord {
  const { control, result } = press;
  const changed = result.after !== result.before;
  const shot = changed
    ? captureScreenshot(ctx, {
        page: target.key,
        filename: `${target.shotBase}.png`,
      })
    : null;
  reportPressEvidence(ctx, { page: target.key, shot }, press);
  const restoredBy = changed ? restore(ctx, target, press) : "none";
  if (process.env.CRAWL_TRACE) console.error(`[${ctx.role.name}] ${control.name} -> ${restoredBy}`);
  return {
    name: control.name,
    tag: control.tag,
    action: "pressed",
    reason: null,
    urlChanged: restoredBy === "navigate",
    stateChanged: changed,
    restoredBy,
    responseMs: result.ms,
    shot,
    logs: result.logs,
  };
}

/** Turns one finished press into a step. */
export function finishPress(ctx: Ctx, target: Target, { control, result }: Press): StepRecord {
  if (result.status === "stale") return errorStep(control, result.reason ?? "stale select");
  if (result.status === "invisible" || result.status === "obstructed")
    return clickFailedStep(ctx, target, { control, result });
  return pressedStep(ctx, target, { control, result });
}

export function skipped(control: ProbedControl, reason: string): StepRecord {
  return {
    name: control.name,
    tag: control.tag,
    ...NO_EFFECT,
    action: "skipped",
    reason,
  };
}
