import { act, renderHook } from "@testing-library/react";
import {
  draftSaveSchema,
  type ReportSectionReadModel,
  reportSectionReadModelSchema,
} from "@weeklyreport/shared";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CURRENT_ITEM_ID,
  makeDraftMergeSection,
  PROJECT_ID,
  RISK_ID,
} from "../../lead-form/draft/lead-form-draft-merge-test-fixtures";
import type { LeadFormDraftSaveInput } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { useLeadFormDraftCore } from "../../lead-form/use-lead-form-draft-core/use-lead-form-draft-core";
import { countLocalOnlyRows } from "../../lead-form-2/lead-section-draft-payload";
import { encodeDraftSaveComparisonKey } from "../conflict-retained-edits/draft-save-comparison-key";
import { persistedReply } from "../conflict-retained-edits/use-lead-form-autosave.fixtures";
import {
  AUTOSAVE_SECTION_ID as SECTION_ID,
  buildAutosaveHarness as buildHarness,
  makeAutosavePayload as makePayload,
  makeAutosaveResponse as makeResponse,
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

describe("useLeadFormAutosave", () => {
  it("saves a visible multilingual neighbour while retaining an invisible-only risk after ACK", async () => {
    const fixture = makeDraftMergeSection();
    const server = reportSectionReadModelSchema.parse({
      ...fixture,
      items: fixture.items.filter((item) => item.id === CURRENT_ITEM_ID),
      decisions: [],
    });
    const visibleText = "Отчёт 报告 👩‍💻 e\u0301";
    const acknowledgement = Promise.withResolvers<ReportSectionReadModel>();
    const { wrapper, calls, writePort } = buildHarness({
      mutationFn: (request) => {
        draftSaveSchema.parse(request);
        return acknowledgement.promise;
      },
    });
    const refetchSection = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(
      () =>
        useLeadFormDraftCore({
          writePort,
          generation: `${server.reportId}:${server.reportSectionId}`,
          serverSection: server,
          sectionIdForActions: server.reportSectionId,
          serverReadOnly: false,
          refetchSection,
        }),
      { wrapper },
    );

    act(() => {
      result.current.apply({
        kind: "item-patch",
        itemId: CURRENT_ITEM_ID,
        patch: { text: visibleText },
      });
      result.current.apply({
        kind: "risks",
        risks: [
          {
            id: RISK_ID,
            productId: PROJECT_ID,
            productName: "Test Product",
            stageNames: ["Development"],
            severity: "at-risk",
            text: "\u200B",
            impact: "Existing impact",
            mitigation: "Existing mitigation",
          },
        ],
      });
    });
    expect(result.current.autosave.state).toBe("pending");
    expect(result.current.draft?.risks[0]?.risk).toBe("\u200B");
    expect(calls).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(calls).toHaveLength(1);
    const request = calls[0];
    if (!request) throw new Error("Missing actual autosave request");
    expect(request.risks).toEqual([]);
    expect(request.items.find((item) => item.id === CURRENT_ITEM_ID)?.text).toBe(visibleText);
    expect(result.current.autosave.isInFlight).toBe(true);
    expect(result.current.lastSaveReceipt).toBeNull();

    // The transport fixture echoes only accepted rows, not the raw local risk.
    const saved = reportSectionReadModelSchema.parse({
      ...persistedReply(request, server),
      risks: [],
    });
    await act(async () => {
      acknowledgement.resolve(saved);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.autosave.state).toBe("saved");
    expect(result.current.autosave.isInFlight).toBe(false);
    expect(result.current.version).toBe(request.version + 1);
    expect(result.current.lastSaveReceipt).toMatchObject({
      reportSectionId: server.reportSectionId,
      version: saved.version,
      expectedVersion: request.version,
      submittedPayload: { risks: [] },
    });
    expect(
      result.current.lastSaveReceipt?.persistedItems?.find((item) => item.id === CURRENT_ITEM_ID)
        ?.text,
    ).toBe(visibleText);
    const raw = result.current.draft;
    if (!raw) throw new Error("Missing raw correction draft after ACK");
    expect(raw.items.find((item) => item.id === CURRENT_ITEM_ID)?.text).toBe(visibleText);
    expect(raw.risks).toMatchObject([
      {
        id: RISK_ID,
        risk: "\u200B",
        impact: "Existing impact",
        mitigation: "Existing mitigation",
      },
    ]);
    expect(countLocalOnlyRows(raw)).toBe(1);
    const leave = new Event("beforeunload", { cancelable: true });
    await act(() => window.dispatchEvent(leave));
    expect(leave.defaultPrevented).toBe(true);
    expect(calls).toHaveLength(1);
    expect(refetchSection).not.toHaveBeenCalled();
  });

  it("compares the saved baseline even when a failed draft becomes read-only", async () => {
    const { wrapper, calls, writePort } = buildHarness({
      mutationFn: () => Promise.reject(new Error("Network down")),
    });
    const baseline = makePayload("server");
    const edited = makePayload("unsaved N");
    const { result, rerender } = renderHook<
      ReturnType<typeof useLeadFormAutosave>,
      { payload: LeadFormDraftSaveInput | null; enabled: boolean }
    >(
      ({ payload, enabled }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled,
          version: 1,
          onVersionChange: vi.fn(),
          initialSavedKey: encodeDraftSaveComparisonKey(baseline),
        }),
      {
        wrapper,
        initialProps: {
          payload: baseline,
          enabled: true,
        },
      },
    );
    expect(result.current.currentPayloadMatchesSavedBaseline).toBe(true);
    rerender({ payload: edited, enabled: true });
    await act(async () => {
      await result.current.forceSave();
    });
    expect(result.current.state).toBe("error");
    expect(result.current.dirty).toBe(true);
    expect(result.current.currentPayloadMatchesSavedBaseline).toBe(false);

    rerender({ payload: edited, enabled: false });
    expect(result.current.dirty).toBe(false);
    expect(result.current.currentPayloadMatchesSavedBaseline).toBe(false);

    // A refetch adopting N, unlike disabling writes, proves it is saved.
    act(() => {
      result.current.adoptBaseline(encodeDraftSaveComparisonKey(edited), "read");
    });
    expect(result.current.currentPayloadMatchesSavedBaseline).toBe(true);
    expect(calls).toHaveLength(1);
    rerender({ payload: null, enabled: false });
    act(() => {
      result.current.primeBaseline("");
    });
    expect(result.current.currentPayloadMatchesSavedBaseline).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("starts idle with no payload, transitions to pending then saving", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { result, rerender } = renderHook(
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

    expect(result.current.state).toBe("idle");
    expect(result.current.dirty).toBe(false);

    rerender({ payload: makePayload("first") });

    // Pending immediately on first dirty change.
    expect(result.current.state).toBe("pending");
    expect(result.current.dirty).toBe(true);
    expect(calls).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(calls).toHaveLength(1);
    expect(result.current.state).toBe("saved");
  });

  it("coalesces two rapid changes within the debounce window into a single mutation call", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { result, rerender } = renderHook(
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
      { wrapper, initialProps: { payload: makePayload("a") } },
    );

    expect(result.current.state).toBe("pending");

    // 1000ms in, change again -> debounce restarts.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    rerender({ payload: makePayload("b") });

    // 1000ms more (2s total since first change, 1s since second).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(calls).toHaveLength(0);

    // 2000ms more — second debounce expires.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(calls).toHaveLength(1);
  });

  it("does not restart the debounce window on a re-render that leaves the payload unchanged", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { rerender } = renderHook(
      ({ payload }: { payload: LeadFormDraftSaveInput | null }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          // A fresh callback identity every render, like a real caller.
          onVersionChange: () => undefined,
          debounceMs: 3000,
        }),
      { wrapper, initialProps: { payload: makePayload("a") } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    // New object, deep-equal content: the debounce must keep counting from the
    // original edit rather than resetting.
    rerender({ payload: makePayload("a") });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(calls).toHaveLength(1);
  });

  it('sets state="saved" and lastSavedAt to a Date after success', async () => {
    const { wrapper, writePort } = buildHarness();
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("hello"),
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(result.current.state).toBe("saved");
    expect(result.current.lastSavedAt).toBeInstanceOf(Date);
  });

  it("does not fire a mutation when payload deep-equals the previously saved payload", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const initial = makePayload("same");
    const { result, rerender } = renderHook(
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
      { wrapper, initialProps: { payload: initial } },
    );

    // First save completes.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(result.current.state).toBe("saved");
    expect(calls).toHaveLength(1);

    // Pass an equivalent (new reference, identical content) payload.
    rerender({ payload: makePayload("same") });

    // dirty must be false; no new pending transition.
    expect(result.current.dirty).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(calls).toHaveLength(1);
  });

  it("does not autosave when enabled=false (e.g. read-only or submitted)", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("locked"),
          enabled: false,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    expect(result.current.dirty).toBe(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(calls).toHaveLength(0);
    expect(result.current.state).toBe("idle");
  });

  it("keeps a rejected save dirty and surfaces the server error", async () => {
    const { wrapper, writePort } = buildHarness({
      mutationFn: () => {
        return Promise.reject(new Error("Network down"));
      },
    });
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("boom"),
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(result.current.state).toBe("error");
    expect(toast.error).toHaveBeenCalledWith(
      "Autosave failed. Check your connection and use Save to retry.",
    );
    expect(result.current.dirty).toBe(true);
  });

  it("after an error the form stays dirty and the next edit retries the save", async () => {
    // Failure keeps dirty=true so the user's work is not silently marked
    // saved; the next edit fires saveDraft again.
    let failNext = true;
    const { wrapper, calls, writePort } = buildHarness({
      mutationFn: (request) => {
        if (failNext) return Promise.reject(new Error("Network down"));
        return Promise.resolve(makeResponse(request));
      },
    });
    const { result, rerender } = renderHook(
      ({ payload }: { payload: LeadFormDraftSaveInput }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper, initialProps: { payload: makePayload("first-try") } },
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.state).toBe("error");
    expect(result.current.dirty).toBe(true);
    expect(calls).toHaveLength(1);

    // Next edit retries: a new payload restarts the debounce and saves.
    failNext = false;
    rerender({ payload: makePayload("second-try") });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(calls).toHaveLength(2);
    expect(result.current.state).toBe("saved");
    expect(result.current.dirty).toBe(false);
  });

  it("blocks beforeunload while dirty and releases the guard after save", async () => {
    // Unsaved edits must arm the beforeunload guard; a successful save
    // must disarm it.
    const { wrapper, writePort } = buildHarness();
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("guard-me"),
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    expect(result.current.dirty).toBe(true);
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    act(() => {
      window.dispatchEvent(dirtyEvent);
    });
    expect(dirtyEvent.defaultPrevented).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(result.current.dirty).toBe(false);

    const cleanEvent = new Event("beforeunload", { cancelable: true });
    act(() => {
      window.dispatchEvent(cleanEvent);
    });
    expect(cleanEvent.defaultPrevented).toBe(false);
  });

  it("forceSave() bypasses debounce and triggers immediate save", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("force-me"),
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 5000,
        }),
      { wrapper },
    );

    // Hook starts pending (debounce in flight), no mutation yet.
    expect(result.current.state).toBe("pending");
    expect(calls).toHaveLength(0);

    // Call forceSave — should bypass the 5s debounce immediately.
    await act(async () => {
      void result.current.forceSave();
      await vi.advanceTimersByTimeAsync(0);
    });

    // Mutation must have fired without advancing timers by 5000ms.
    expect(calls).toHaveLength(1);
    expect(result.current.state).toBe("saved");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(calls).toHaveLength(1);
  });
});
