import { writeFileSync } from "node:fs";
import { join } from "node:path";

import type { PressLog, PressResult } from "../batch.ts";
import { SLOW_MS } from "../constants.ts";
import type { FullControl, FullProbe } from "../full-probe/full-probe.ts";
import { add, type Ctx, type Place } from "../full-probe/logs.ts";
import { axeProbe } from "../pairwise/probe.ts";
import type { StepRecord } from "../states/types.ts";

export type StateEvidence = Readonly<{
  id: string;
  depth: number;
  path: readonly string[];
  controlsFound: number;
  shot: string;
  dom: string;
  signature: string;
  status: "observed" | "depth-limit";
}>;

export type EvidencePlace = Readonly<{
  key: string;
  tag: string;
  depth: number;
  path: readonly string[];
}>;

type AxeViolation = Readonly<{
  id: string;
  impact: string | null;
  help: string;
  nodes: number;
  sample: string;
}>;

export function fullShot(ctx: Ctx, base: string): string {
  const shot = `${base}.png`;
  const [result] = ctx.browser.batch([["screenshot", "--full", join(ctx.dir, shot)]]);
  if (!result?.ok) throw new Error(`Screenshot failed: ${result?.error ?? "no result"}`);
  return shot;
}

export function stateEvidence(ctx: Ctx, place: EvidencePlace, probe: FullProbe): StateEvidence {
  const shot = fullShot(ctx, place.tag);
  const dom = `${place.tag}.json`;
  writeFileSync(join(ctx.dir, dom), JSON.stringify(probe, null, 2));
  return {
    id: place.tag,
    depth: place.depth,
    path: place.path,
    controlsFound: probe.controls.length,
    shot,
    dom,
    signature: probe.signature,
    status: place.depth >= ctx.config.maxDepth ? "depth-limit" : "observed",
  };
}

function addViolations(ctx: Ctx, location: Place, violations: readonly AxeViolation[]): void {
  for (const violation of violations)
    add(ctx, location, {
      severity: ["critical", "serious"].includes(violation.impact ?? "") ? "medium" : "low",
      kind: `axe-${violation.id}`,
      detail: `${violation.help} (${violation.nodes} nodes, ${violation.sample})`,
    });
}

/** An open surface covers the page: only the issues of its own controls count. */
function visibleGeometry(probe: FullProbe): FullProbe["geometry"] {
  const visibleNames = new Set(
    probe.controls.filter((c) => c.surface === probe.surface).map((c) => c.name),
  );
  return probe.surface
    ? probe.geometry.filter((issue) => visibleNames.has(issue.target))
    : probe.geometry;
}

function addGeometryIssues(ctx: Ctx, location: Place, geometry: FullProbe["geometry"]): void {
  for (const issue of geometry)
    add(ctx, location, {
      severity: issue.kind.startsWith("target-under") ? "low" : "medium",
      kind: issue.kind,
      detail: `${issue.target}: ${issue.detail}`,
    });
}

interface AuditInput {
  readonly probe: FullProbe;
  readonly axeSource: string;
}

export function auditFullState(
  ctx: Ctx,
  place: Readonly<{ key: string; shot: string }>,
  { probe, axeSource }: AuditInput,
): Readonly<{ axeViolations: number; geometryIssues: number }> {
  const violations = ctx.browser.evaluate(axeProbe(axeSource)) as readonly AxeViolation[];
  const location = { page: place.key, shot: place.shot };
  addViolations(ctx, location, violations);
  const geometry = visibleGeometry(probe);
  addGeometryIssues(ctx, location, geometry);
  return { axeViolations: violations.length, geometryIssues: geometry.length };
}

function logFindings(ctx: Ctx, location: Place, logs: readonly PressLog[]): void {
  for (const log of logs.filter(({ kind }) => kind !== "network")) {
    add(ctx, location, {
      severity: log.kind === "page-error" ? "high" : "medium",
      kind: log.kind,
      detail: log.detail,
    });
  }
}

export interface StepAttempt {
  readonly control: FullControl;
  readonly press?: PressResult;
  readonly reason?: string;
  readonly shot: string | null;
  readonly error?: boolean;
}

function noteSlowPress(ctx: Ctx, location: Place, { control, press }: StepAttempt): void {
  if (press && press.ms > SLOW_MS)
    add(ctx, location, {
      severity: "low",
      kind: "slow-response",
      detail: `${control.name}: ${press.ms} ms`,
    });
}

function stepAction({ error, reason }: StepAttempt): StepRecord["action"] {
  if (error) return "error";
  return reason ? "skipped" : "pressed";
}

/** A control that was never pressed changed nothing and has no timing or logs. */
function stepRecord(ctx: Ctx, place: EvidencePlace, attempt: StepAttempt): StepRecord {
  const { control, press, shot } = attempt;
  return {
    name: control.name,
    tag: control.tag,
    elementId: control.elementId,
    state: ctx.config.state,
    depth: place.depth,
    path: [...place.path, control.name],
    action: stepAction(attempt),
    reason: attempt.reason ?? null,
    urlChanged: press?.urlChanged ?? false,
    stateChanged: press ? press.before !== press.after : false,
    restoredBy: "none",
    responseMs: press?.ms ?? null,
    shot,
    logs: press?.logs ?? [],
  };
}

export function fullStep(ctx: Ctx, place: EvidencePlace, attempt: StepAttempt): StepRecord {
  const location = { page: place.key, shot: attempt.shot };
  logFindings(ctx, location, attempt.press?.logs ?? []);
  noteSlowPress(ctx, location, attempt);
  return stepRecord(ctx, place, attempt);
}
