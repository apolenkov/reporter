import type { BatchOutcome, PressResult } from "../batch.ts";
import { REPEAT_LIMIT, SHOT_INDEX_WIDTH } from "../constants.ts";
import type { Ctx } from "../full-probe/logs.ts";
import { skipReason } from "../pairwise/policy.ts";
import {
  finishPress,
  hung,
  recoveredPress,
  runBatch,
  skipped,
  type Target,
} from "../pairwise/press.ts";
import type { PageProbe, ProbedControl } from "../pairwise/probe.ts";
import type { StepRecord } from "../states/types.ts";

export type PageRef = Readonly<{ key: string; url: string; tag: string }>;

export const identity = (c: ProbedControl): string => `${c.tag}|${c.role ?? ""}|${c.name}`;

/** Row-repeated controls ("Details for X", "X inspect status") share a family: only the first few are pressed. */
export function controlFamily(control: ProbedControl): string {
  const name = control.name
    // a health row's name starts with its visible product, stages and status, all row data
    .replace(/^.+ inspect status$/, "* inspect status")
    .replace(/^.+: (?=[a-z ]+$)/, "*: ");
  const [first = "", ...rest] = name.split(" ");
  // plain lowercase words are the label; names, codes and numbers are row data
  const shape = [first, ...rest.map((w) => (/^[a-z()]+$/.test(w) ? w : "*"))]
    .join(" ")
    .replaceAll(/(\* )+/g, "* ");
  return `${control.tag}|${control.role ?? ""}|${shape}`;
}

export interface Counters {
  pressed: number;
  families: Map<string, number>;
}

/** What a planning round works from: the first probe, the controls found again now, and the tallies so far. */
export type Plan = Readonly<{
  probe: PageProbe;
  live: ReadonlyMap<string, ProbedControl>;
  counters: Counters;
}>;

type Entry = Readonly<{
  index: number;
  control: ProbedControl;
  reason: string | null;
  live: ProbedControl | null;
}>;

/** Decides, without pressing, what happens to every control from `from` on (counters are a copy). */
export function planEntries(ctx: Ctx, plan: Plan, from: number): readonly Entry[] {
  const families = new Map(plan.counters.families);
  let { pressed } = plan.counters;
  return plan.probe.controls.slice(from).map((control, offset) => {
    const family = controlFamily(control);
    const repeated = families.get(family) === REPEAT_LIMIT;
    const capped = pressed >= ctx.config.maxControls;
    const target = plan.live.get(identity(control)) ?? null;
    const reason =
      skipReason(control) ??
      (repeated ? `repeat: ${REPEAT_LIMIT} similar controls already pressed` : null) ??
      (capped ? `cap: more than ${ctx.config.maxControls} controls per page` : null) ??
      (target ? null : "gone: an earlier press changed the view");
    if (!reason) {
      pressed += 1;
      families.set(family, (families.get(family) ?? 0) + 1);
    }
    return { index: from + offset, control, reason, live: target };
  });
}

type Round = Readonly<{
  steps: readonly StepRecord[];
  /** Recovery failed; the owner must stop without querying the unknown page again. */
  aborted?: boolean;
  /** Index to plan next, or null when the page is finished. */
  next: number | null;
}>;

function pressTargets(
  ctx: Ctx,
  page: PageRef,
  entries: readonly Entry[],
): ReturnType<typeof runBatch> {
  const targets = entries.flatMap((e) => (e.live && !e.reason ? [e.live] : []));
  if (targets.length === 0)
    return {
      outcome: { results: [], stopped: false, req: 0, took: 0 },
      hungReason: null,
      restored: true,
    };
  return runBatch(ctx, { key: page.key, url: page.url, shotBase: "" }, targets);
}

const GONE = "gone: an earlier press changed the view";

/** Records one finished press; `stop` is set when the page was left changed and must be probed again. */
function pressOne(
  ctx: Ctx,
  target: Target,
  control: ProbedControl,
  result: PressResult,
): Readonly<{ step: StepRecord; stop: boolean }> {
  if (result.status === "gone") return { step: skipped(control, GONE), stop: false };
  console.error(`[${ctx.role.name}@${ctx.width}] ${target.key} :: ${control.name}`);
  return {
    step: finishPress(ctx, target, control, result),
    stop: result.after !== result.before || result.urlChanged,
  };
}

function countPress(counters: Counters, control: ProbedControl): void {
  Object.assign(counters, { pressed: counters.pressed + 1 });
  const family = controlFamily(control);
  counters.families.set(family, (counters.families.get(family) ?? 0) + 1);
}

/** The batch ended before this control: it was never reached, or the browser hung on it. */
function cutShort(
  ctx: Ctx,
  at: Readonly<{
    steps: StepRecord[];
    target: Target;
    control: ProbedControl;
    index: number;
  }>,
  hungReason: string | null,
): Round {
  if (hungReason === null) return { steps: at.steps, next: at.index };
  at.steps.push(hung(ctx, at.target, at.control, hungReason));
  return { steps: at.steps, next: at.index + 1 };
}

interface RecoveryScope {
  readonly ctx: Ctx;
  readonly page: PageRef;
  readonly hungReason: string | null;
  readonly counters: Counters;
}

function recoveredStep(
  scope: RecoveryScope,
  entry: Entry,
  result: PressResult | undefined,
): Readonly<{ step: StepRecord; stop: boolean }> {
  const target = { key: scope.page.key, url: scope.page.url, shotBase: "" };
  if (!result) {
    return {
      step: hung(scope.ctx, target, entry.control, scope.hungReason ?? "recovery failed"),
      stop: true,
    };
  }
  if (result.status === "gone") return { step: skipped(entry.control, GONE), stop: false };
  const step = recoveredPress(scope.ctx, target, entry.control, result);
  countPress(scope.counters, entry.control);
  return { step, stop: false };
}

function recordRecoveredEntry(
  scope: RecoveryScope,
  entry: Entry,
  result: PressResult | undefined,
  steps: StepRecord[],
): boolean {
  if (entry.reason || !entry.live) {
    steps.push(skipped(entry.control, entry.reason ?? "gone"));
    return false;
  }
  const recovered = recoveredStep(scope, entry, result);
  steps.push(recovered.step);
  return recovered.stop;
}

function recoveredRound(
  ctx: Ctx,
  page: PageRef,
  entries: readonly Entry[],
  recovery: Readonly<{
    outcome: BatchOutcome;
    hungReason: string | null;
    counters: Counters;
  }>,
): Round {
  const steps: StepRecord[] = [];
  const scope: RecoveryScope = {
    ctx,
    page,
    hungReason: recovery.hungReason,
    counters: recovery.counters,
  };
  let used = 0;
  for (const entry of entries) {
    const live = !entry.reason && entry.live;
    const result = live ? recovery.outcome.results[used++] : undefined;
    if (recordRecoveredEntry(scope, entry, result, steps)) break;
  }
  return { steps, next: null, aborted: true };
}

type PressedEntry =
  | Readonly<{ kind: "cut"; target: Target }>
  | Readonly<{ kind: "pressed"; step: StepRecord; stop: boolean }>;

interface PressScope {
  readonly ctx: Ctx;
  readonly page: PageRef;
  readonly counters: Counters;
}

function pressEntryResult(
  scope: PressScope,
  entry: Entry,
  result: PressResult | undefined,
): PressedEntry {
  const target = {
    key: scope.page.key,
    url: scope.page.url,
    shotBase: `${scope.page.tag}-c${String(entry.index).padStart(SHOT_INDEX_WIDTH, "0")}`,
  };
  if (!result) return { kind: "cut", target };
  const { step, stop } = pressOne(scope.ctx, target, entry.control, result);
  if (result.status !== "gone") countPress(scope.counters, entry.control);
  return { kind: "pressed", step, stop };
}

type PlannedEntry =
  | Readonly<{ kind: "cut"; target: Target; used: number }>
  | Readonly<{ kind: "done"; step: StepRecord; stop: boolean; used: number }>;

function pressPlannedEntry(
  scope: PressScope,
  entry: Entry,
  outcome: BatchOutcome,
  used: number,
): PlannedEntry {
  if (entry.reason || !entry.live) {
    return {
      kind: "done",
      step: skipped(entry.control, entry.reason ?? "gone"),
      stop: false,
      used,
    };
  }
  const result = outcome.results[used];
  const nextUsed = used + 1;
  const pressed = pressEntryResult(scope, entry, result);
  if (pressed.kind === "cut") return { kind: "cut", target: pressed.target, used: nextUsed };
  return { kind: "done", step: pressed.step, stop: pressed.stop, used: nextUsed };
}

/** Presses the planned controls in one browser call; returns the steps and the next index to plan. */
export function pressEntries(
  ctx: Ctx,
  page: PageRef,
  entries: readonly Entry[],
  counters: Counters,
): Round {
  const { outcome, hungReason, restored } = pressTargets(ctx, page, entries);
  if (!restored)
    return recoveredRound(ctx, page, entries, {
      outcome,
      hungReason,
      counters,
    });
  const steps: StepRecord[] = [];
  const scope: PressScope = { ctx, page, counters };
  let used = 0;
  for (const entry of entries) {
    const planned = pressPlannedEntry(scope, entry, outcome, used);
    used = planned.used;
    if (planned.kind === "cut")
      return cutShort(
        ctx,
        { steps, target: planned.target, control: entry.control, index: entry.index },
        hungReason,
      );
    steps.push(planned.step);
    if (planned.stop) return { steps, next: entry.index + 1 };
  }
  return { steps, next: null };
}
