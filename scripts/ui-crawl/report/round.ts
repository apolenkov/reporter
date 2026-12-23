import type { BatchOutcome, PressResult } from "../batch.ts";
import { REPEAT_LIMIT, SHOT_INDEX_WIDTH } from "../constants.ts";
import type { Ctx } from "../full-probe/logs.ts";
import { skipReason } from "../pairwise/policy.ts";
import {
  finishPress,
  hung,
  type Press,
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
  { control, result }: Press,
): Readonly<{ step: StepRecord; stop: boolean }> {
  if (result.status === "gone") return { step: skipped(control, GONE), stop: false };
  console.error(`[${ctx.role.name}@${ctx.width}] ${target.key} :: ${control.name}`);
  return {
    step: finishPress(ctx, target, { control, result }),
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
  at.steps.push(hung(ctx, at.target, { control: at.control, cause: hungReason }));
  return { steps: at.steps, next: at.index + 1 };
}

interface RecoveryScope {
  readonly ctx: Ctx;
  readonly page: PageRef;
  readonly hungReason: string | null;
  readonly counters: Counters;
}

/** One planned entry of a round and the press result the batch reached for it, if any. */
interface EntryAttempt {
  readonly entry: Entry;
  readonly result: PressResult | undefined;
}

/** Pairs every planned entry with the batch result made for it; entries that are never pressed get none. */
function batchAttempts(entries: readonly Entry[], outcome: BatchOutcome): readonly EntryAttempt[] {
  let used = 0;
  return entries.map((entry) => {
    const live = !entry.reason && entry.live;
    return { entry, result: live ? outcome.results[used++] : undefined };
  });
}

function recoveredStep(
  scope: RecoveryScope,
  { entry, result }: EntryAttempt,
): Readonly<{ step: StepRecord; stop: boolean }> {
  const target = { key: scope.page.key, url: scope.page.url, shotBase: "" };
  if (!result) {
    return {
      step: hung(scope.ctx, target, {
        control: entry.control,
        cause: scope.hungReason ?? "recovery failed",
      }),
      stop: true,
    };
  }
  if (result.status === "gone") return { step: skipped(entry.control, GONE), stop: false };
  const step = recoveredPress(scope.ctx, target, { control: entry.control, result });
  countPress(scope.counters, entry.control);
  return { step, stop: false };
}

function recordRecoveredEntry(
  scope: RecoveryScope,
  attempt: EntryAttempt,
  steps: StepRecord[],
): boolean {
  const { entry } = attempt;
  if (entry.reason || !entry.live) {
    steps.push(skipped(entry.control, entry.reason ?? "gone"));
    return false;
  }
  const recovered = recoveredStep(scope, attempt);
  steps.push(recovered.step);
  return recovered.stop;
}

function recoveredRound(scope: RecoveryScope, attempts: readonly EntryAttempt[]): Round {
  const steps: StepRecord[] = [];
  for (const attempt of attempts) {
    if (recordRecoveredEntry(scope, attempt, steps)) break;
  }
  return { steps, next: null, aborted: true };
}

/** What a press round works from: the browser context, the page and the tallies so far. */
export interface PressScope {
  readonly ctx: Ctx;
  readonly page: PageRef;
  readonly counters: Counters;
}

type PressedEntry =
  | Readonly<{ kind: "cut"; target: Target }>
  | Readonly<{ kind: "done"; step: StepRecord; stop: boolean }>;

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
  const { step, stop } = pressOne(scope.ctx, target, { control: entry.control, result });
  if (result.status !== "gone") countPress(scope.counters, entry.control);
  return { kind: "done", step, stop };
}

function pressPlannedEntry(scope: PressScope, { entry, result }: EntryAttempt): PressedEntry {
  if (entry.reason || !entry.live) {
    return {
      kind: "done",
      step: skipped(entry.control, entry.reason ?? "gone"),
      stop: false,
    };
  }
  return pressEntryResult(scope, entry, result);
}

/** Turns the batch results into steps; a cut-short batch or a changed page ends the round early. */
function pressedRound(
  scope: PressScope,
  attempts: readonly EntryAttempt[],
  hungReason: string | null,
): Round {
  const steps: StepRecord[] = [];
  for (const attempt of attempts) {
    const planned = pressPlannedEntry(scope, attempt);
    if (planned.kind === "cut")
      return cutShort(
        scope.ctx,
        {
          steps,
          target: planned.target,
          control: attempt.entry.control,
          index: attempt.entry.index,
        },
        hungReason,
      );
    steps.push(planned.step);
    if (planned.stop) return { steps, next: attempt.entry.index + 1 };
  }
  return { steps, next: null };
}

/** Presses the planned controls in one browser call; returns the steps and the next index to plan. */
export function pressEntries(scope: PressScope, entries: readonly Entry[]): Round {
  const { outcome, hungReason, restored } = pressTargets(scope.ctx, scope.page, entries);
  const attempts = batchAttempts(entries, outcome);
  if (!restored) return recoveredRound({ ...scope, hungReason }, attempts);
  return pressedRound(scope, attempts, hungReason);
}
