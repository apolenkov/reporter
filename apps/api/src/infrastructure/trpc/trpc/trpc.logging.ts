import type { TRPCError } from "@trpc/server";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { MS_PER_SECOND, type Role } from "@weeklyreport/shared";

import { httpRequestDurationSeconds } from "../../metrics/metrics.registry.js";
import type { TrpcContext } from "./trpc.context.js";

type TrpcLogger = TrpcContext["logger"];

const TRPC_REQUEST_LOG_PHASE = "trpc.request";

const SLOW_TRPC_MS = 500;

function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

// The breadcrumb runs on every request before the log level is checked, so a
// deep or wide payload must not grow the debug line (or the stack).
const MAX_SHAPE_DEPTH = 5;
const MAX_SHAPE_KEYS = 50;

// Only the first element carries the element shape, matching the pre-bounds
// descriptor.
function describeArray(value: readonly unknown[], depth: number, seen: WeakSet<object>): string {
  if (depth >= MAX_SHAPE_DEPTH) return "…";
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  if (value.length === 0) return "array[0]";
  const inner = describeShape(value[0], depth + 1, seen);
  return `array[${value.length}]<${inner}>`;
}

function describeObject(value: object, depth: number, seen: WeakSet<object>): string {
  if (depth >= MAX_SHAPE_DEPTH) return "…";
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  // Deterministic key ordering for a debug shape string — the default
  // code-unit sort, spelled as a comparator so the intent is lint-visible.
  const keys = Object.keys(value).sort(compareCodeUnits);
  const shown = keys.slice(0, MAX_SHAPE_KEYS);
  const hidden = keys.length - shown.length;
  const suffix = hidden > 0 ? `,+${hidden} more` : "";
  return `object{${shown.join(",")}${suffix}}`;
}

// Compact response-shape descriptor for debug logs. Auth and admin responses
// can contain PII, so logs include keys and lengths but never values.
function describeShape(value: unknown, depth = 0, seen = new WeakSet<object>()): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return describeArray(value, depth, seen);
  if (typeof value === "object") return describeObject(value, depth, seen);
  return typeof value;
}

const SAFE_CAUSE_CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

export function deriveCauseInfo(cause: unknown): { causeCode?: string; name: string } | undefined {
  if (!(cause instanceof Error)) return undefined;
  const causeCode = "code" in cause ? cause.code : undefined;
  return {
    name: cause.constructor.name,
    ...(typeof causeCode === "string" && SAFE_CAUSE_CODE.test(causeCode) ? { causeCode } : {}),
  };
}

function observeTrpcDuration(
  identity: TrpcCallIdentity,
  statusCode: string,
  durationMs: number,
): void {
  httpRequestDurationSeconds.observe(
    {
      method: identity.type.toUpperCase(),
      route: `/trpc/${identity.procedure}`,
      status_code: statusCode,
    },
    durationMs / MS_PER_SECOND,
  );
}

// Caller identity repeated on the start/end pair so a log search on either
// end of a request returns the same fields.
export interface TrpcCallIdentity {
  readonly procedure: string;
  readonly type: string;
  readonly userId: string | null;
  readonly role: Role | null;
}

export function logRequestStart(logger: TrpcLogger, identity: TrpcCallIdentity): void {
  logger.info("trpc request start", {
    phase: TRPC_REQUEST_LOG_PHASE,
    stage: "start",
    ...identity,
  });
}

export interface TrpcInputSource {
  readonly path: string;
  readonly type: string;
  readonly getRawInput: () => Promise<unknown>;
}

// Debug-level input breadcrumb. Log shape only, never raw values: report
// text, UUIDs, emails and admin edits can all appear in tRPC input.
export async function logInputBreadcrumb(
  logger: TrpcLogger,
  { path, type, getRawInput }: TrpcInputSource,
): Promise<void> {
  try {
    const rawInput = await getRawInput();
    if (rawInput === undefined) return;
    logger.debug("trpc request input", {
      phase: TRPC_REQUEST_LOG_PHASE,
      stage: "input",
      procedure: path,
      type,
      inputShape: describeShape(rawInput),
    });
  } catch {
    // getRawInput() can throw on malformed bodies — the actual error will
    // still surface from next() below, so just skip the debug breadcrumb.
  }
}

export interface TrpcSuccess {
  readonly duration: number;
  readonly data: unknown;
}

function warnIfSlow(logger: TrpcLogger, identity: TrpcCallIdentity, duration: number): void {
  if (duration <= SLOW_TRPC_MS) return;
  logger.warn("slow trpc procedure", {
    phase: TRPC_REQUEST_LOG_PHASE,
    stage: "slow",
    procedure: identity.procedure,
    type: identity.type,
    duration,
  });
}

// Shape only (keys/lengths) — never values (PII leak risk).
function logOutputShape(logger: TrpcLogger, identity: TrpcCallIdentity, data: unknown): void {
  try {
    logger.debug("trpc request output", {
      phase: TRPC_REQUEST_LOG_PHASE,
      stage: "output",
      procedure: identity.procedure,
      type: identity.type,
      outputShape: describeShape(data),
    });
  } catch {
    // Non-introspectable result — skip the breadcrumb rather than throw.
  }
}

export function recordTrpcSuccess(
  logger: TrpcLogger,
  identity: TrpcCallIdentity,
  { duration, data }: TrpcSuccess,
): void {
  observeTrpcDuration(identity, "200", duration);

  warnIfSlow(logger, identity, duration);
  logger.info("trpc request end", {
    phase: TRPC_REQUEST_LOG_PHASE,
    stage: "end",
    ...identity,
    duration,
    status: "success",
  });
  logOutputShape(logger, identity, data);
}

export interface TrpcFailure {
  readonly duration: number;
  readonly error: TRPCError;
}

export function recordTrpcFailure(
  logger: TrpcLogger,
  identity: TrpcCallIdentity,
  { duration, error }: TrpcFailure,
): void {
  observeTrpcDuration(identity, String(getHTTPStatusCodeFromError(error)), duration);

  const causeInfo = deriveCauseInfo(error.cause);

  logger.error("trpc request end", {
    phase: TRPC_REQUEST_LOG_PHASE,
    stage: "end",
    ...identity,
    duration,
    status: "error",
    error: {
      code: error.code,
      ...(causeInfo ? { cause: causeInfo } : {}),
    },
  });
}
