import assert from "node:assert/strict";
import { mock, test } from "node:test";

const calls: string[] = [];
const probeState: {
  execute?: (args: readonly string[]) => Promise<Record<string, unknown>>;
} = {};
mock.module(new URL("../lead-form/browser.ts", import.meta.url).href, {
  exports: {
    command: async (args: readonly string[]) => {
      calls.push(args[0] ?? "");
      const execute = probeState.execute;
      if (execute === undefined) throw new Error("Focus diagnostic probe was not initialized");
      return execute(args);
    },
  },
});
const { assertFocused } = await import("../lead-form/focus.js");

const MODES = ["reject", "serialize", "diagnostic", "abort", "non-error", "success"] as const;

type Mode = (typeof MODES)[number];

function diagnosticReply(mode: Mode): Record<string, unknown> {
  if (mode === "reject") throw new Error("secondary diagnostic failure");
  if (mode === "serialize") return { result: 1n };
  return {
    result: mode === "success" ? "Inspect" : { marker: "diagnostic available" },
  };
}

function scriptedCommand(mode: Mode, failure: unknown) {
  return async (args: readonly string[]): Promise<Record<string, unknown>> => {
    await Promise.resolve();
    if (args[0] !== "wait") return diagnosticReply(mode);
    if (mode !== "success") throw failure;
    return {};
  };
}

async function caughtFocusFailure(): Promise<unknown> {
  try {
    await assertFocused("Inspect", "fixture-session");
  } catch (error) {
    return error;
  }
  return undefined;
}

function assertCaught(mode: Mode, caught: unknown, failure: unknown): void {
  if (mode === "success") assert.equal(caught, undefined);
  else assert.equal(caught, failure);
}

function assertOriginalMessage(mode: Mode, original: Error): void {
  if (mode === "diagnostic") assert.match(original.message, /diagnostic available/u);
  if (mode === "reject" || mode === "serialize")
    assert.equal(original.message, "original focus timeout");
}

for (const mode of MODES) {
  void test(mode, async () => {
    calls.length = 0;
    const original = new Error("original focus timeout");
    if (mode === "abort") original.name = "AbortError";
    const failure: unknown = mode === "non-error" ? "original non-error" : original;
    probeState.execute = scriptedCommand(mode, failure);
    const caught = await caughtFocusFailure();
    // Sanity proves the canonical physical module mock drove the real helper;
    // a loader failure is not a product RED.
    assert.deepEqual(calls, mode === "abort" || mode === "non-error" ? ["wait"] : ["wait", "eval"]);
    assertCaught(mode, caught, failure);
    assertOriginalMessage(mode, original);
  });
}
