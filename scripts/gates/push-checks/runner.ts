import { spawn } from "node:child_process";
import { once } from "node:events";

import { type CheckStep, MAX_PARALLEL_STEPS } from "./steps.ts";

interface StepResult {
  readonly id: string;
  readonly outcome: "passed" | "failed" | "skipped";
  readonly elapsedMs: number;
}

export interface RunSummary {
  readonly failed: readonly string[];
  readonly passed: readonly string[];
  readonly skipped: readonly string[];
}

export interface PartPlan {
  readonly name: string;
  readonly steps: readonly CheckStep[];
}

export interface PartRun {
  readonly name: string;
  readonly summary: RunSummary;
  readonly elapsedMs: number;
}

// A plan without parts (a push) shows no part lines, so its output stays as it was.
const ANONYMOUS_PART = "start";

const MS_PER_SECOND = 1000;

const describe = (step: CheckStep): string =>
  [step.command, ...step.args]
    .map((part) => (/\s/u.test(part) ? JSON.stringify(part) : part))
    .join(" ");

const spawnStep = async (step: CheckStep): Promise<number> => {
  const child = spawn(step.command, step.args, {
    env: step.env === undefined ? process.env : { ...process.env, ...step.env },
    stdio: "inherit",
  });
  try {
    const [code, signal] = (await once(child, "close")) as [number | null, NodeJS.Signals | null];
    return signal === null ? (code ?? 1) : 1;
  } catch {
    return 1;
  }
};

const formatSeconds = (elapsedMs: number): string => `${(elapsedMs / MS_PER_SECOND).toFixed(1)}s`;

const runStep = async (step: CheckStep): Promise<StepResult> => {
  if (step.skipReason !== undefined) {
    console.log(`[skip] ${step.id}: ${step.skipReason}`);
    return { id: step.id, outcome: "skipped", elapsedMs: 0 };
  }
  const started = Date.now();
  console.log(`[start] ${step.id}: ${describe(step)}`);
  const code = await spawnStep(step);
  const elapsedMs = Date.now() - started;
  if (code === 0) {
    console.log(`[ok] ${step.id} (${formatSeconds(elapsedMs)})`);
    return { id: step.id, outcome: "passed", elapsedMs };
  }
  console.error(`[fail] ${step.id} exited ${code} (${formatSeconds(elapsedMs)})`);
  return { id: step.id, outcome: "failed", elapsedMs };
};

const runPool = async (steps: readonly CheckStep[]): Promise<StepResult[]> => {
  const queue = [...steps];
  const worker = async (): Promise<StepResult[]> => {
    const results: StepResult[] = [];
    while (queue.length > 0) {
      const step = queue.shift();
      if (step !== undefined) results.push(await runStep(step));
    }
    return results;
  };
  const workerCount = Math.min(MAX_PARALLEL_STEPS, queue.length);
  const workers = Array.from({ length: workerCount }, () => worker());
  return (await Promise.all(workers)).flat();
};

export const runSteps = async (steps: readonly CheckStep[]): Promise<RunSummary> => {
  const phases = [...new Set(steps.map((step) => step.phase))].toSorted(
    (left, right) => left - right,
  );
  const results: StepResult[] = [];
  for (const phase of phases) {
    const phaseSteps = steps.filter((step) => step.phase === phase);
    const phaseResults = await runPool(phaseSteps);
    results.push(...phaseResults);
    if (phaseResults.some((result) => result.outcome === "failed")) {
      console.error("[stop] later phases skipped after a failed check");
      break;
    }
  }
  const byOutcome = (outcome: StepResult["outcome"]): readonly string[] =>
    results.filter((result) => result.outcome === outcome).map((result) => result.id);
  return {
    failed: byOutcome("failed"),
    passed: byOutcome("passed"),
    skipped: byOutcome("skipped"),
  };
};

const stepPart = (step: CheckStep): string => step.part ?? ANONYMOUS_PART;

/** Groups steps by their part, keeping the order of first mention and of the steps. */
export const splitIntoParts = (steps: readonly CheckStep[]): readonly PartPlan[] =>
  [...new Set(steps.map(stepPart))].map((name) => ({
    name,
    steps: steps.filter((step) => stepPart(step) === name),
  }));

/** One summary of all parts that ran, in the shape the phases summary had. */
export const mergeParts = (parts: readonly PartRun[]): RunSummary => ({
  failed: parts.flatMap((part) => part.summary.failed),
  passed: parts.flatMap((part) => part.summary.passed),
  skipped: parts.flatMap((part) => part.summary.skipped),
});

/** Runs one part and prints its line: the label, then the outcome with its time. */
const runPart = async (label: string, part: PartPlan): Promise<PartRun> => {
  console.log(`[start] ${label}: ${part.steps.length} checks`);
  const started = Date.now();
  const summary = await runSteps(part.steps);
  const elapsedMs = Date.now() - started;
  console.log(
    `[${summary.failed.length === 0 ? "ok" : "fail"}] ${label} (${formatSeconds(elapsedMs)})`,
  );
  return { name: part.name, summary, elapsedMs };
};

/** Runs the parts in order; a red part stops the later ones. Each line names its part. */
export const runParts = async (steps: readonly CheckStep[]): Promise<PartRun[]> => {
  const parts = splitIntoParts(steps);
  if (parts.length === 1 && parts[0]?.name === ANONYMOUS_PART) {
    const started = Date.now();
    const summary = await runSteps(steps);
    return [{ name: ANONYMOUS_PART, summary, elapsedMs: Date.now() - started }];
  }
  const runs: PartRun[] = [];
  for (const [index, part] of parts.entries()) {
    const run = await runPart(`part ${index + 1}/${parts.length} ${part.name}`, part);
    runs.push(run);
    if (run.summary.failed.length > 0) {
      console.error(`[stop] later parts skipped after the failed part ${run.name}`);
      break;
    }
  }
  return runs;
};
