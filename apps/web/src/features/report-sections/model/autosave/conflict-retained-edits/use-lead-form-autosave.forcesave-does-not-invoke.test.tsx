import { act, renderHook, type RenderHookResult } from "@testing-library/react";
import { type ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LeadFormDraftSaveInput as Sent } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import { encodeAutosaveComparisonKey } from "../autosave-stable-stringify";
import type { DraftSaveContent, PersistedSaveResult } from "../autosave-types";
import { useLeadFormAutosave } from "../use-lead-form-autosave/use-lead-form-autosave";
import { encodeDraftSaveComparisonKey } from "./draft-save-comparison-key";
import { persistedReply, persistedSection } from "./use-lead-form-autosave.fixtures";
import {
  AUTOSAVE_SECTION_ID as SECTION_ID,
  buildAutosaveHarness as buildHarness,
  makeAutosavePayload as makePayload,
  makeAutosaveResponse as makeResponse,
} from "./use-lead-form-autosave-harness";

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
  it("forceSave() does not invoke the mutation when the payload is absent", async () => {
    const { wrapper, calls, writePort } = buildHarness();
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: null,
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    await act(async () => {
      await result.current.forceSave();
    });

    expect(calls).toHaveLength(0);
    expect(result.current.state).toBe("idle");
  });

  it("exposes isInFlight while a save is pending", async () => {
    // Use a slow mutation to hold isPending=true for inspection.
    let resolveMutation!: () => void;
    const { wrapper, writePort } = buildHarness({
      mutationFn: (request) =>
        new Promise<ReportSectionReadModel>((resolve) => {
          resolveMutation = () => {
            resolve(makeResponse(request));
          };
        }),
    });

    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload: makePayload("in-flight"),
          enabled: true,
          version: 1,
          onVersionChange: vi.fn(),
          debounceMs: 3000,
        }),
      { wrapper },
    );

    await act(async () => {
      void result.current.forceSave();
      await vi.advanceTimersByTimeAsync(0);
    });

    // While mutation is pending, isInFlight should be true.
    expect(result.current.isInFlight).toBe(true);

    await act(async () => {
      resolveMutation();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.isInFlight).toBe(false);
    expect(result.current.state).toBe("saved");
  });
});

describe("encodeAutosaveComparisonKey", () => {
  it("assigns explicit comparison keys to top-level and nested undefined", () => {
    expect(encodeAutosaveComparisonKey(undefined)).toBe("undefined");
    expect(encodeAutosaveComparisonKey({ value: undefined })).toBe('{"value":undefined}');
  });

  it("distinguishes sparse array holes from explicit undefined entries", () => {
    const sparse = [undefined, "value"];
    expect(Reflect.deleteProperty(sparse, "0")).toBe(true);

    expect(encodeAutosaveComparisonKey(sparse)).toBe('[<hole>,"value"]');
    expect(encodeAutosaveComparisonKey(sparse)).not.toBe(
      encodeAutosaveComparisonKey([undefined, "value"]),
    );
  });

  it.each([
    {
      label: "ASCII keys",
      left: { beta: 2, alpha: 1 },
      right: { alpha: 1, beta: 2 },
      expected: '{"alpha":1,"beta":2}',
    },
    {
      label: "distinct keys tied by collation",
      left: { "\u00E9": 1, "e\u0301": 2 },
      right: { "e\u0301": 2, "\u00E9": 1 },
      expected: '{"e\u0301":2,"\u00E9":1}',
    },
    {
      label: "existing nonzero collation",
      left: { B: 2, a: 1 },
      right: { a: 1, B: 2 },
      expected: '{"a":1,"B":2}',
    },
  ])(
    "produces the same key regardless of object insertion order: $label",
    ({ left, right, expected }) => {
      expect(encodeAutosaveComparisonKey(left)).toBe(expected);
      expect(encodeAutosaveComparisonKey(right)).toBe(expected);
    },
  );

  it("produces different keys for payloads that differ only by a Date-typed field", () => {
    const decision = {
      text: "Ship v2",
      owner: "Alice",
      impact: "impact",
      deadline: new Date("2026-01-01T00:00:00.000Z"),
      stageNames: ["Development"],
    };
    const early = { ...makePayload(), decisions: [decision] };
    const late = {
      ...makePayload(),
      decisions: [{ ...decision, deadline: new Date("2026-02-01T00:00:00.000Z") }],
    };

    expect(encodeAutosaveComparisonKey(early)).not.toBe(encodeAutosaveComparisonKey(late));
  });

  it("serializes a Date as its ISO string rather than collapsing it to {}", () => {
    const deadline = new Date("2026-01-01T00:00:00.000Z");
    expect(encodeAutosaveComparisonKey({ deadline })).toBe(
      `{"deadline":${JSON.stringify(deadline.toISOString())}}`,
    );
  });
});

type Drop =
  | "overwrite"
  | "suppression"
  | "failure-cleanup"
  | "rebase-null"
  | "adopt"
  | "activation"
  | "dispose";
type QueuedHook = RenderHookResult<
  ReturnType<typeof useLeadFormAutosave>,
  { payload: DraftSaveContent; sectionId: string; enabled: boolean }
>;

function rebaseNullArgs(drop: Drop, edited: DraftSaveContent) {
  if (drop !== "rebase-null") return {};
  return {
    onSaved: () => ({
      savedKey: encodeDraftSaveComparisonKey(edited),
      queuedPayload: null,
    }),
  };
}

function applyDrop(
  drop: Drop,
  { result, rerender, unmount }: QueuedHook,
  initial: DraftSaveContent,
): void {
  if (drop === "overwrite")
    act(() => {
      void result.current.savePersisted("replacement");
    });
  if (drop === "adopt")
    act(() => {
      result.current.adoptBaseline(encodeDraftSaveComparisonKey(initial), "read");
    });
  if (drop === "activation")
    rerender({
      payload: {
        ...initial,
        reportSectionId: "99999999-9999-4999-8999-999999999999",
      },
      sectionId: "99999999-9999-4999-8999-999999999999",
      enabled: true,
    });
  if (drop === "dispose") unmount();
  if (drop === "suppression") rerender({ payload: initial, sectionId: SECTION_ID, enabled: false });
}

function settleFlight(
  drop: Drop,
  flight: PromiseWithResolvers<ReportSectionReadModel>,
  { request, server }: { request: Sent | undefined; server: ReportSectionReadModel },
): void {
  if (drop === "failure-cleanup") {
    flight.reject(new Error("failed before commit"));
    return;
  }
  if (!request) {
    throw new Error("No in-flight request");
  }
  flight.resolve(persistedReply(request, server));
}

type Fault = "rejection" | "wrong-fields" | "stale-version" | "nonadvancing-version";

function faultedReply(
  fault: Fault,
  request: Sent,
  server: ReportSectionReadModel,
): Promise<ReportSectionReadModel> {
  if (fault === "rejection") return Promise.reject(new Error("connection lost"));
  const response = persistedReply(request, server);
  if (fault === "wrong-fields") return Promise.resolve({ ...response, items: server.items });
  if (fault === "stale-version") return Promise.resolve({ ...response, version: 0 });
  return Promise.resolve({ ...response, version: request.version });
}

describe("persisted autosave intent", () => {
  it("writes an equal baseline at the current CAS version and accepts only its actual ACK", async () => {
    let server = persistedSection("baseline");
    const { wrapper, writePort, calls } = buildHarness({
      mutationFn: (request) => {
        expect(request.version).toBe(server.version);
        server = persistedReply(request, server);
        return Promise.resolve(server);
      },
    });
    const payload = sectionToDraftPayload(server);
    const { result } = renderHook(
      () =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: SECTION_ID,
          payload,
          enabled: true,
          version: server.version,
          initialSavedKey: encodeDraftSaveComparisonKey(payload),
          onVersionChange: vi.fn(),
        }),
      { wrapper },
    );
    let receipt: PersistedSaveResult | undefined;
    await act(async () => {
      receipt = await result.current.savePersisted("restore");
    });
    expect(receipt).toMatchObject({
      status: "accepted",
      token: "restore",
      version: 2,
      payload,
    });
    expect(calls).toHaveLength(1);
    await act(async () => {
      await result.current.forceSave();
    });
    expect(calls).toHaveLength(1);
  });

  it.each([
    "overwrite",
    "suppression",
    "failure-cleanup",
    "rebase-null",
    "adopt",
    "activation",
    "dispose",
  ] as const)("settles a queued persisted attempt exactly once on %s", async (drop) => {
    const server = persistedSection("baseline");
    const initial = sectionToDraftPayload(server);
    const edited = sectionToDraftPayload(persistedSection("in-flight edit"));
    const flight = Promise.withResolvers<ReportSectionReadModel>();
    const { wrapper, writePort, calls } = buildHarness({
      mutationFn: (request) =>
        calls.length === 1 ? flight.promise : Promise.resolve(persistedReply(request, server)),
    });
    const hook = renderHook(
      ({ payload, sectionId, enabled }) =>
        useLeadFormAutosave({
          writePort,
          reportSectionId: sectionId,
          payload,
          enabled,
          version: 1,
          initialSavedKey: encodeDraftSaveComparisonKey(initial),
          onVersionChange: vi.fn(),
          ...rebaseNullArgs(drop, edited),
        }),
      {
        wrapper,
        initialProps: {
          payload: edited,
          sectionId: SECTION_ID,
          enabled: true,
        },
      },
    );
    const { result, rerender } = hook;
    let regular: Promise<void> | undefined;
    act(() => {
      regular = result.current.forceSave();
    });
    rerender({ payload: initial, sectionId: SECTION_ID, enabled: true });
    const settle = vi.fn();
    let pending: Promise<PersistedSaveResult> | undefined;
    act(() => {
      pending = result.current.savePersisted("queued").then((outcome) => {
        settle(outcome);
        return outcome;
      });
    });
    expect(settle).not.toHaveBeenCalled();
    applyDrop(drop, hook, initial);
    await act(async () => {
      settleFlight(drop, flight, { request: calls[0], server });
      await regular;
      await pending;
    });
    const status = ["suppression", "activation", "dispose"].includes(drop)
      ? "obsolete"
      : "superseded";
    expect(settle).toHaveBeenCalledExactlyOnceWith({
      status,
      token: "queued",
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6000);
    });
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it.each(["rejection", "wrong-fields", "stale-version", "nonadvancing-version"] as const)(
    "retains an unconfirmed %s and requires explicit retry",
    async (fault) => {
      let server = persistedSection("baseline");
      let attempts = 0;
      const payload = sectionToDraftPayload(persistedSection("intended"));
      const { wrapper, writePort, calls } = buildHarness({
        mutationFn: (request) => {
          attempts++;
          if (attempts === 1) return faultedReply(fault, request, server);
          server = persistedReply(request, server);
          return Promise.resolve(server);
        },
      });
      const { result } = renderHook(
        () =>
          useLeadFormAutosave({
            writePort,
            payload,
            reportSectionId: SECTION_ID,
            enabled: true,
            version: 1,
            onVersionChange: vi.fn(),
          }),
        { wrapper },
      );
      let outcome: PersistedSaveResult | undefined;
      await act(async () => {
        void result.current.savePersisted("first").then((v) => (outcome = v));
        await vi.advanceTimersByTimeAsync(0);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000);
      });
      expect(calls).toHaveLength(1);
      await act(async () => {
        await result.current.savePersisted("retry");
        result.current.retrySameAttempt("first");
        await vi.advanceTimersByTimeAsync(0);
      });
      const sent = fault === "rejection";
      expect(outcome?.status).toBe(sent ? "accepted" : undefined);
      expect(calls).toHaveLength(sent ? 2 : 1);
    },
  );
});

it.each(["dispose", "A-B-A"] as const)(
  "invalidates an in-flight persisted intent exactly once on %s",
  async (transition) => {
    const first = persistedSection("captured A");
    const pendingResponse = Promise.withResolvers<ReportSectionReadModel>();
    const { wrapper, writePort, calls } = buildHarness({
      mutationFn: () => pendingResponse.promise,
    });
    const onVersionChange = vi.fn();
    const { result, rerender, unmount } = renderHook(
      ({ payload, sectionId }) =>
        useLeadFormAutosave({
          writePort,
          payload,
          reportSectionId: sectionId,
          enabled: true,
          version: 1,
          onVersionChange,
          initialSavedKey: encodeDraftSaveComparisonKey(payload),
        }),
      {
        wrapper,
        initialProps: {
          payload: sectionToDraftPayload(first),
          sectionId: SECTION_ID,
        },
      },
    );
    const settled = vi.fn();
    let forced: Promise<unknown> | undefined;
    act(() => {
      forced = result.current.savePersisted("old-activation").then(settled);
    });
    if (transition === "dispose") unmount();
    if (transition === "A-B-A") {
      const sectionB = "99999999-9999-4999-8999-999999999999";
      rerender({
        payload: sectionToDraftPayload(persistedSection("B", sectionB)),
        sectionId: sectionB,
      });
      rerender({
        payload: sectionToDraftPayload(persistedSection("new A")),
        sectionId: SECTION_ID,
      });
    }
    await act(async () => {
      await forced;
    });
    expect(settled).toHaveBeenCalledExactlyOnceWith({
      status: "obsolete",
      token: "old-activation",
    });
    const request = calls[0];
    if (!request) throw new Error("Missing captured request");
    await act(async () => {
      pendingResponse.resolve(persistedReply(request, first));
      await pendingResponse.promise;
    });
    expect(settled).toHaveBeenCalledTimes(1);
    expect(onVersionChange).not.toHaveBeenCalled();
    if (transition !== "dispose") {
      expect(result.current.lastSavedAt).toBeNull();
      expect(result.current.currentPayloadMatchesSavedBaseline).toBe(true);
    }
  },
);
