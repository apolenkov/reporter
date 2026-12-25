import { act, renderHook } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import type { LeadFormDraftSaveInput } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { LeadFormWriteError } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { encodeAutosaveComparisonKey } from "../autosave-stable-stringify";
import {
  AUTOSAVE_SECTION_ID as SECTION_ID,
  buildAutosaveHarness as buildHarness,
  makeAutosavePayload as makePayload,
} from "../conflict-retained-edits/use-lead-form-autosave-harness";
import { useLeadFormAutosave } from "./use-lead-form-autosave";

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe("useLeadFormAutosave — queueing, versioning & conflicts", () => {
  it.each([
    [
      "a raw browser transport failure",
      new TypeError("Failed to fetch"),
      "The server is temporarily unavailable. Try again in a minute.",
    ],
    ["an error without a message", new Error(""), "Check your connection and use Save to retry."],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("shows one actionable toast for %s", async (_label, failure, advice) => {
    document.cookie = "NEXT_LOCALE=en";
    onTestFinished(() => {
      document.cookie = "NEXT_LOCALE=; max-age=0";
    });
    const { wrapper, writePort } = buildHarness({
      mutationFn: () => Promise.reject(failure),
    });
    const { rerender } = renderHook(
      ({ payload }: { payload: LeadFormDraftSaveInput | null }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      {
        wrapper,
        initialProps: { payload: null as LeadFormDraftSaveInput | null },
      },
    );

    rerender({ payload: makePayload("first") });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(`Autosave failed. ${advice}`);
  });

  it("routes a stale-version CONFLICT to onConflict and suppresses the generic toast", async () => {
    const onConflict = vi.fn();
    const conflictError = new LeadFormWriteError("conflict", "stale");
    const { wrapper, writePort } = buildHarness({
      mutationFn: () => Promise.reject(conflictError),
    });
    const { rerender } = renderHook(
      ({ payload }: { payload: LeadFormDraftSaveInput | null }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          onConflict,
          debounceMs: 3000,
        }),
      {
        wrapper,
        initialProps: { payload: null as LeadFormDraftSaveInput | null },
      },
    );

    rerender({ payload: makePayload("first") });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(onConflict).toHaveBeenCalledTimes(1);
    // The caller owns the conflict surface (refetch + tailored message), so the
    // hook must NOT also fire its generic autosave-failed toast.
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("a CONFLICT with a queued edit hands off to onConflict without re-arming a retry", async () => {
    const onConflict = vi.fn();
    let rejectFirst!: () => void;
    const conflictError = new LeadFormWriteError("conflict", "stale");
    const { calls, wrapper, writePort } = buildHarness({
      mutationFn: () =>
        // Promise executors receive resolve first; only reject is needed here.
        new Promise<ReportSectionReadModel>((_resolve, reject) => {
          rejectFirst = () => {
            reject(conflictError);
          };
        }),
    });
    const { rerender } = renderHook(
      ({ payload }: { payload: LeadFormDraftSaveInput }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          onConflict,
          debounceMs: 3000,
        }),
      { wrapper, initialProps: { payload: makePayload("edit A") } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(calls).toHaveLength(1);

    // Queue edit B behind the in-flight save, then fail the save with a 409.
    rerender({ payload: makePayload("edit B") });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(calls).toHaveLength(1);

    await act(async () => {
      rejectFirst();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onConflict).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalled();

    // The conflict flow owns recovery (refetch + rebuild): replaying the
    // queued edit against the stale version would just 409 again, so no
    // retry save may fire on its own.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(calls).toHaveLength(1);
  });

  it("renders idle and clean when initialSavedKey already matches the first payload key", () => {
    const { wrapper, writePort } = buildHarness();
    const payload = makePayload("already-saved");
    const initialSavedKey = encodeAutosaveComparisonKey(payload);

    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
          initialSavedKey,
        }),
      { wrapper },
    );

    // Primed clean from the first render — no edit, so never pending.
    expect(result.current.dirty).toBe(false);
    expect(result.current.state).toBe("idle");
  });
});
