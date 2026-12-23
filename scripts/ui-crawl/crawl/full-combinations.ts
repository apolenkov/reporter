import { readFullProbe } from "../full-probe/full-probe.ts";
import type { FullFrame } from "../full-probe/full-restore.ts";
import {
  cannotContinue,
  executeControl,
  type FullSession,
  observeEffect,
  restoreOrRebase,
} from "../full-probe/full-session.ts";
import type { StateEvidence } from "./full-evidence.ts";
import { factorTarget, factorValue, type FilterPlan, type FullFactor } from "./full-filters.ts";
import { childKnown } from "./full-plan.ts";

type Descend = (frame: FullFrame) => StateEvidence | undefined;

function unavailable(
  session: FullSession,
  values: Readonly<Record<string, string>>,
  reason: string,
): void {
  Object.assign(session, { limited: true });
  session.pairs.push({ values, reason, status: "skipped", shot: null });
}

type Selection = Readonly<{ frame: FullFrame } | { reason: string }>;

interface FactorChoice {
  readonly factor: FullFactor;
  readonly value: string;
}

function selectFactor(
  session: FullSession,
  current: FullFrame,
  { factor, value }: FactorChoice,
): Selection {
  const probe = readFullProbe(session.ctx.browser);
  if (factorValue(probe, factor) === value) return { frame: current };
  if (session.presses >= session.ctx.config.maxControls)
    return { reason: "pairwise: control budget reached" };
  const control = factorTarget(probe, factor, value);
  if (!control) return { reason: `pairwise: value unavailable ${factor.id}=${value}` };
  if (!executeControl(session, current, control))
    return { reason: `pairwise: failed to select ${factor.id}=${value}` };
  const after = observeEffect(session, current);
  return {
    frame: {
      probe: after,
      path: [...current.path, { control, expected: after.signature }],
      depth: current.depth + 1,
      known: childKnown(current),
    },
  };
}

interface RowFactor {
  readonly factor: FullFactor;
  readonly values: Readonly<Record<string, string>>;
}

/** Selects the row's value of one factor; a write seen on the way spoils the whole row. */
function applyRowValue(
  session: FullSession,
  current: FullFrame,
  { factor, values }: RowFactor,
): Selection {
  const value = values[factor.id];
  if (value === undefined) return { reason: `pairwise: no value for ${factor.id}` };
  const step = selectFactor(session, current, { factor, value });
  if ("reason" in step) return step;
  return session.mutated ? { reason: "pairwise: write request changed the baseline" } : step;
}

interface CombinationRow {
  readonly plan: FilterPlan;
  readonly values: Readonly<Record<string, string>>;
}

function selectCombination(
  session: FullSession,
  frame: FullFrame,
  { plan, values }: CombinationRow,
): Selection {
  let current = frame;
  for (const factor of plan.factors) {
    const step = applyRowValue(session, current, { factor, values });
    if ("reason" in step) return step;
    current = step.frame;
  }
  const probe = readFullProbe(session.ctx.browser);
  const mismatch = plan.factors.find((factor) => factorValue(probe, factor) !== values[factor.id]);
  return mismatch
    ? { reason: `pairwise: resulting value differs for ${mismatch.id}` }
    : { frame: { ...current, probe } };
}

function restoreCombination(session: FullSession, frame: FullFrame, plan: FilterPlan): void {
  const trigger = plan.factors[0]?.controls[0];
  if (!trigger || session.mutated) return;
  restoreOrRebase(session, frame, trigger);
}

interface Observation {
  readonly values: Readonly<Record<string, string>>;
  readonly descend: Descend;
}

function observe(session: FullSession, frame: FullFrame, { values, descend }: Observation): void {
  const evidence = descend(frame);
  session.pairs.push({
    values,
    status: evidence ? "observed" : "error",
    reason: evidence ? null : "pairwise: resulting state has no evidence",
    shot: evidence?.shot ?? null,
  });
}

interface RowExploration extends CombinationRow {
  readonly descend: Descend;
}

function exploreRow(session: FullSession, frame: FullFrame, row: RowExploration): void {
  const { plan, values, descend } = row;
  const selected = session.mutated
    ? { reason: "pairwise: prior write changed the baseline" }
    : selectCombination(session, frame, row);
  if ("reason" in selected) unavailable(session, values, selected.reason);
  else observe(session, selected.frame, { values, descend });
  if (!cannotContinue(session)) restoreCombination(session, frame, plan);
}

interface Exploration {
  readonly plan: FilterPlan;
  readonly descend: Descend;
}

/** A generated row becomes observed only after every value is verified together in the DOM. */
export function exploreCombinations(
  session: FullSession,
  frame: FullFrame,
  { plan, descend }: Exploration,
): void {
  for (const values of plan.combinations) {
    if (session.aborted) break;
    exploreRow(session, frame, { plan, values, descend });
  }
}
