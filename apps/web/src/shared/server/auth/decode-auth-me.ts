import "server-only";

import { type UserSession, userSessionSchema } from "@weeklyreport/shared";

export type ServerSessionResult =
  | { readonly status: "authenticated"; readonly session: UserSession }
  | { readonly status: "anonymous" }
  | { readonly status: "unavailable" };

const INVALID_PAYLOAD = Symbol("invalid-auth-me-payload");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isSuperJsonEnvelope(value: unknown): value is { readonly json?: unknown } {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  return Object.hasOwn(record, "json") && keys.every((key) => key === "json" || key === "meta");
}

function decodeAuthMePayload(body: unknown): unknown {
  if (!Array.isArray(body) || body.length === 0) return INVALID_PAYLOAD;
  const entry: unknown = body[0];
  if (!isRecord(entry) || Object.hasOwn(entry, "error")) return INVALID_PAYLOAD;
  const result = entry.result;
  if (!isRecord(result)) return INVALID_PAYLOAD;
  const data = result.data;
  if (!isSuperJsonEnvelope(data) || !Object.hasOwn(data, "json")) return INVALID_PAYLOAD;
  const payload = data.json;
  return payload === undefined ? INVALID_PAYLOAD : payload;
}

/** Distinguishes a reliable anonymous/authenticated answer from an unknown failure. */
export function decodeAuthMeResult(body: unknown): ServerSessionResult {
  const payload = decodeAuthMePayload(body);
  if (payload === INVALID_PAYLOAD) return { status: "unavailable" };
  if (payload === null) return { status: "anonymous" };
  const parsed = userSessionSchema.safeParse(payload);
  return parsed.success
    ? { status: "authenticated", session: parsed.data }
    : { status: "unavailable" };
}

export function decodeAuthMeResponse(body: unknown): UserSession | null {
  const result = decodeAuthMeResult(body);
  return result.status === "authenticated" ? result.session : null;
}
