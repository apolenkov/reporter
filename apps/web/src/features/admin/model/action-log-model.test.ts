import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { serializeActionLogEvent } from "./action-log-model";

const EVENT: AdminActionLogEvent = {
  id: "action-1",
  createdAt: "2026-08-14T10:15:30.000Z",
  userId: "admin-user",
  role: "admin",
  procedure: "admin.saveUser",
  targetId: "target-user",
  status: "fail",
  reason: "BAD_REQUEST",
  ip: "127.0.0.1",
  correlationId: "request-1",
  durationMs: 18,
};

describe("serializeActionLogEvent", () => {
  it("copies the exact allowlist in deterministic order", () => {
    expect(serializeActionLogEvent(EVENT)).toBe(
      JSON.stringify(
        {
          id: "action-1",
          createdAt: "2026-08-14T10:15:30.000Z",
          userId: "admin-user",
          role: "admin",
          procedure: "admin.saveUser",
          targetId: "target-user",
          status: "fail",
          reason: "BAD_REQUEST",
          ip: "127.0.0.1",
          correlationId: "request-1",
          durationMs: 18,
        },
        null,
        2,
      ),
    );
  });

  it("ignores a runtime field outside the allowlist", () => {
    const unsafeEvent = { ...EVENT, rawPayload: { secret: true } };

    expect(serializeActionLogEvent(unsafeEvent)).not.toContain("rawPayload");
    expect(serializeActionLogEvent(unsafeEvent)).not.toContain("secret");
  });
});
