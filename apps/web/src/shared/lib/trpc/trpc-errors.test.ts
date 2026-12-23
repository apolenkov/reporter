import { TRPCClientError } from "@trpc/client";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { isConflictError, isRecordChangedError } from "./trpc";

// ---------------------------------------------------------------------------
// isConflictError — optimistic-lock 409 detection
// ---------------------------------------------------------------------------

function makeConflictError(
  data: { code?: string; httpStatus?: number } = { code: "CONFLICT" },
): TRPCClientError<never> {
  const err = new TRPCClientError<never>("stale");
  Object.defineProperty(err, "data", { value: data, configurable: true });
  return err;
}

describe("isConflictError", () => {
  it("is true for a tRPC CONFLICT code", () => {
    expect(isConflictError(makeConflictError({ code: "CONFLICT" }))).toBe(true);
  });

  it("is true for HTTP 409 even without the code", () => {
    expect(isConflictError(makeConflictError({ httpStatus: 409 }))).toBe(true);
  });

  it("is false for other tRPC error codes", () => {
    expect(isConflictError(makeConflictError({ code: "BAD_REQUEST" }))).toBe(false);
  });

  it("is false for plain Errors and non-error values", () => {
    expect(isConflictError(new Error("conflict"))).toBe(false);
    expect(isConflictError(null)).toBe(false);
    expect(isConflictError({ data: { code: "CONFLICT" } })).toBe(false);
  });
});

describe("isRecordChangedError", () => {
  it("matches only the stable server message", () => {
    expect(isRecordChangedError(new Error(ADMIN_RECORD_CHANGED_MESSAGE))).toBe(true);
    expect(isRecordChangedError(new Error("other conflict"))).toBe(false);
    expect(isRecordChangedError(null)).toBe(false);
  });
});
