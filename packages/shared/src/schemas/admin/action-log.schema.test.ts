import { describe, expect, expectTypeOf, it } from "vitest";

import {
  type AdminActionLogEvent,
  adminActionLogEventSchema,
  adminActionLogListInputSchema,
  adminActionLogPageSchema,
} from "../../index.js";

const SUCCESS_EVENT = {
  id: "action-1",
  createdAt: "2026-08-14T10:15:30.000Z",
  userId: "user-1",
  role: "admin",
  procedure: "admin.updateUser",
  targetId: null,
  status: "success",
  reason: null,
  ip: null,
  correlationId: "request-1",
  durationMs: 12,
} as const;

describe("adminActionLogEventSchema", () => {
  it("accepts the complete success allowlist and freezes the projection", () => {
    const event = adminActionLogEventSchema.parse(SUCCESS_EVENT);

    expect(event).toEqual(SUCCESS_EVENT);
    expect(Object.isFrozen(event)).toBe(true);
    expectTypeOf(event).toEqualTypeOf<AdminActionLogEvent>();
  });

  it.each([
    "BAD_REQUEST",
    "INTERNAL_SERVER_ERROR",
    "TOO_MANY_REQUESTS",
    "CLIENT_CLOSED_REQUEST",
  ] as const)("accepts the bounded failure classification %s", (reason) => {
    expect(
      adminActionLogEventSchema.parse({
        ...SUCCESS_EVENT,
        status: "fail",
        reason,
        role: "viewer",
        targetId: "report-1",
        ip: "127.0.0.1",
      }),
    ).toMatchObject({ status: "fail", reason });
  });

  it.each([
    ["unknown property", { ...SUCCESS_EVENT, payload: { secret: true } }],
    ["arbitrary reason", { ...SUCCESS_EVENT, status: "fail", reason: "boom" }],
    ["success reason", { ...SUCCESS_EVENT, reason: "BAD_REQUEST" }],
    ["missing failure reason", { ...SUCCESS_EVENT, status: "fail" }],
    ["malformed timestamp", { ...SUCCESS_EVENT, createdAt: "14.08.2026" }],
    ["invalid status", { ...SUCCESS_EVENT, status: "failure" }],
    ["invalid role", { ...SUCCESS_EVENT, role: "director" }],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("rejects %s", (_label, candidate) => {
    expect(adminActionLogEventSchema.safeParse(candidate).success).toBe(false);
  });
});

describe("adminActionLogListInputSchema", () => {
  it("accepts an optional trimmed query up to 100 characters and failedOnly", () => {
    const input = adminActionLogListInputSchema.parse({
      limit: 20,
      query: `  ${"x".repeat(100)}  `,
      failedOnly: true,
    });

    expect(input.query).toHaveLength(100);
    expect(input.failedOnly).toBe(true);
    expect(Object.isFrozen(input)).toBe(true);
  });

  it("rejects a query longer than 100 characters after trimming", () => {
    expect(
      adminActionLogListInputSchema.safeParse({ limit: 20, query: "x".repeat(101) }).success,
    ).toBe(false);
  });

  it("accepts operation codes matched by the visible labels", () => {
    const input = adminActionLogListInputSchema.parse({
      limit: 20,
      query: "Saved user",
      procedureCodes: ["admin.saveUser", "admin.saveProject"],
    });

    expect(input.procedureCodes).toEqual(["admin.saveUser", "admin.saveProject"]);
  });

  it("rejects a non-boolean failure filter and an out-of-range limit", () => {
    expect(adminActionLogListInputSchema.safeParse({ limit: 20, failedOnly: "yes" }).success).toBe(
      false,
    );
    expect(adminActionLogListInputSchema.safeParse({ limit: 101 }).success).toBe(false);
    expect(
      adminActionLogListInputSchema.safeParse({ limit: 20, procedureCodes: [""] }).success,
    ).toBe(false);
    expect(
      adminActionLogListInputSchema.safeParse({
        limit: 20,
        procedureCodes: Array.from({ length: 101 }, (_, index) => `code.${String(index)}`),
      }).success,
    ).toBe(false);
  });
});

describe("adminActionLogPageSchema", () => {
  it("accepts nullable continuation and freezes the item collection", () => {
    const page = adminActionLogPageSchema.parse({
      items: [SUCCESS_EVENT],
      nextCursor: null,
    });

    expect(page.nextCursor).toBeNull();
    expect(Object.isFrozen(page)).toBe(true);
    expect(Object.isFrozen(page.items)).toBe(true);
    expect(Object.isFrozen(page.items[0])).toBe(true);
    expectTypeOf(page.items).toEqualTypeOf<readonly AdminActionLogEvent[]>();
  });

  it("rejects page properties outside the public contract", () => {
    expect(
      adminActionLogPageSchema.safeParse({
        items: [SUCCESS_EVENT],
        nextCursor: "action-1",
        total: 1,
      }).success,
    ).toBe(false);
  });
});
