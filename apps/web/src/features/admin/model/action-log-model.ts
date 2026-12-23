import type { AdminActionLogEvent } from "@weeklyreport/shared";

/** Serializes only the public allowlist in a stable, reviewable key order. */
export function serializeActionLogEvent(event: AdminActionLogEvent): string {
  return JSON.stringify(
    {
      id: event.id,
      createdAt: event.createdAt,
      userId: event.userId,
      role: event.role,
      procedure: event.procedure,
      targetId: event.targetId,
      status: event.status,
      reason: event.reason,
      ip: event.ip,
      correlationId: event.correlationId,
      durationMs: event.durationMs,
    },
    null,
    2,
  );
}
