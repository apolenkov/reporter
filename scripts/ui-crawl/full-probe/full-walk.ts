import { exploreCombinations } from "../crawl/full-combinations.ts";
import type { StateEvidence } from "../crawl/full-evidence.ts";
import { type FilterPlan, filterPlan } from "../crawl/full-filters.ts";
import {
  childKnown,
  controlKey,
  familySkipReason,
  fullControlReason,
  fullUrl,
  matchControl,
  rowSkipReason,
  stateControls,
} from "../crawl/full-plan.ts";
import { syntheticSkipReason } from "../states/synthetic.ts";
import { awaitFullProbe, type FullControl, readFullProbe } from "./full-probe.ts";
import type { FullFrame } from "./full-restore.ts";
import {
  cannotContinue,
  captureState,
  executeControl,
  type FullSession,
  observeEffect,
  recordSkip,
  restoreOrRebase,
} from "./full-session.ts";

function policyReason(session: FullSession, control: FullControl): string | null {
  return (
    syntheticSkipReason(control, session.ctx) ??
    fullControlReason(control) ??
    rowSkipReason(control, session.representatives) ??
    familySkipReason(control, session.representatives)
  );
}

function limitReason(session: FullSession, frame: FullFrame): string | null {
  if (session.mutated) return "baseline-mutated: a write is being rebased";
  if (frame.depth >= session.ctx.config.maxDepth)
    return `depth-limit: ${session.ctx.config.maxDepth}`;
  if (session.presses >= session.ctx.config.maxControls)
    return `control-limit: ${session.ctx.config.maxControls}`;
  return null;
}

function dangerOrder(control: FullControl): number {
  return Number(
    control.type === "submit" ||
      /\b(submit|publish|reopen|approve|request changes|confirm|save)\b/i.test(control.name),
  );
}

/** True when the press left the page as it was. */
function failedEffect(session: FullSession, frame: FullFrame, control: FullControl): false {
  Object.assign(session, { limited: true });
  if (!session.mutated) restoreOrRebase(session, frame, control);
  return false;
}

/** Only a state of the same page is walked; after a write or on another page it is just captured. */
function exploreChild(session: FullSession, frame: FullFrame, child: FullFrame): void {
  const samePage = !session.mutated && fullUrl(child.probe.url) === fullUrl(frame.probe.url);
  if (samePage) walkFrame(session, child);
  else captureState(session, child);
}

interface PressedControl {
  readonly control: FullControl;
  readonly index: number;
}

/** Restores the parent and writes into the press's step how it was done. */
function returnToParent(
  session: FullSession,
  frame: FullFrame,
  { control, index }: PressedControl,
): void {
  const restoredBy = restoreOrRebase(session, frame, control);
  const recorded = session.steps[index];
  if (recorded && restoredBy) session.steps.splice(index, 1, { ...recorded, restoredBy });
}

function visitEffect(session: FullSession, frame: FullFrame, control: FullControl): boolean {
  const effect = executeControl(session, frame, control);
  if (session.aborted) return false;
  if (effect?.unchanged) return true;
  if (!effect) return failedEffect(session, frame, control);
  const after = observeEffect(session, frame);
  exploreChild(session, frame, {
    probe: after,
    path: [...frame.path, { control, expected: after.signature }],
    depth: frame.depth + 1,
    known: childKnown(frame),
  });
  if (cannotContinue(session)) return false;
  returnToParent(session, frame, { control, index: effect.index });
  return false;
}

/**
 * A control missing because the page is still coming back is waited for by DOM events (until the page shows
 * its parent state again) before it counts as gone.
 */
function liveControl(
  session: FullSession,
  frame: FullFrame,
  control: FullControl,
): FullControl | undefined {
  const { browser } = session.ctx;
  const probe = session.probeCache ?? readFullProbe(browser);
  Object.assign(session, { probeCache: probe });
  const found = matchControl(probe, control, frame.probe);
  if (found) return found;
  const settled = awaitFullProbe(browser, frame.probe.signature);
  Object.assign(session, { probeCache: settled });
  return matchControl(settled, control, frame.probe);
}

interface Candidate {
  readonly control: FullControl;
  readonly finiteIds: ReadonlySet<string>;
}

/** Bound or pairwise reason to leave a policy-approved control alone. */
function skipReason(
  session: FullSession,
  frame: FullFrame,
  { control, finiteIds }: Candidate,
): string | null {
  const limited = limitReason(session, frame);
  if (limited) {
    Object.assign(session, { limited: true });
    return limited;
  }
  return finiteIds.has(control.elementId)
    ? "pairwise: finite combinations recorded separately"
    : null;
}

function cutShort(session: FullSession, frame: FullFrame, control: FullControl): void {
  Object.assign(session, { limited: true });
  recordSkip(session, frame, {
    control,
    reason: "baseline-mutated: a write cut this branch short",
  });
}

function pressLive(session: FullSession, frame: FullFrame, live: FullControl): void {
  const cache = session.probeCache;
  Object.assign(session, { probeCache: null });
  // an unchanged page keeps its probe for the next control
  if (visitEffect(session, frame, live)) Object.assign(session, { probeCache: cache });
}

interface PlannedControl {
  readonly control: FullControl;
  readonly reason: string | null;
}

function walkControl(
  session: FullSession,
  frame: FullFrame,
  { control, reason }: PlannedControl,
): void {
  if (reason) {
    recordSkip(session, frame, { control, reason });
    return;
  }
  const live = liveControl(session, frame, control);
  if (live) {
    pressLive(session, frame, live);
    return;
  }
  Object.assign(session, { limited: true });
  recordSkip(session, frame, { control, reason: "gone: control vanished before action" });
}

interface PolicyCandidate extends Candidate {
  readonly policy: string | null;
}

function visitPlanned(
  session: FullSession,
  frame: FullFrame,
  { control, policy, finiteIds }: PolicyCandidate,
): void {
  if (!session.mutated) {
    const reason = policy ?? skipReason(session, frame, { control, finiteIds });
    walkControl(session, frame, { control, reason });
  }
  // the root frame is walked again from the written baseline; deeper branches are cut and say so
  else if (frame.depth > 0) cutShort(session, frame, control);
}

interface WalkPlan {
  /** Controls in visiting order, each with the policy reason to leave it alone. */
  readonly reasons: ReadonlyMap<FullControl, string | null>;
  readonly finiteIds: ReadonlySet<string>;
}

function walkControls(
  session: FullSession,
  frame: FullFrame,
  { reasons, finiteIds }: WalkPlan,
): void {
  for (const [control, policy] of reasons) {
    if (session.aborted) break;
    visitPlanned(session, frame, { control, policy, finiteIds });
  }
}

interface FiniteExploration {
  readonly plan: FilterPlan;
  readonly enabled: boolean;
}

/** Explores the combinations when allowed and returns the ids of the controls they cover. */
function exploreFinite(
  session: FullSession,
  frame: FullFrame,
  { plan, enabled }: FiniteExploration,
): ReadonlySet<string> {
  if (!enabled) return new Set();
  exploreCombinations(session, frame, {
    plan,
    descend: (next) => walkFrame(session, next, false),
  });
  return new Set(
    plan.factors.flatMap((factor) => factor.controls.map((control) => control.elementId)),
  );
}

/** Explore the opened surface before returning to its parent; every bound is visible in evidence. */
export function walkFrame(
  session: FullSession,
  frame: FullFrame,
  combinations = true,
): StateEvidence | undefined {
  if (session.visited.has(frame.probe.signature))
    return session.states.find((state) => state.signature === frame.probe.signature);
  session.visited.add(frame.probe.signature);
  const evidence = captureState(session, frame);
  const controls = stateControls(frame.probe)
    .filter(
      (control) => !frame.known.has(controlKey(control)) && !session.done.has(controlKey(control)),
    )
    .sort((a, b) => dangerOrder(a) - dangerOrder(b));
  const reasons = new Map(
    controls.map((control) => [control, policyReason(session, control)] as const),
  );
  const plan = filterPlan(controls.filter((control) => reasons.get(control) === null));
  const enabled = combinations && !limitReason(session, frame);
  const finiteIds = exploreFinite(session, frame, { plan, enabled });
  walkControls(session, frame, { reasons, finiteIds });
  return evidence;
}
