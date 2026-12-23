import assert from "node:assert/strict";
import test, { mock } from "node:test";

import type { BrowserSnapshot } from "../../lead-form/browser.js";

const commands: string[][] = [];
const snapshotState: { snapshots: BrowserSnapshot[]; failWait: Error | null } = {
  snapshots: [],
  failWait: null,
};

const command = mock.fn((args: readonly string[]) => {
  commands.push([...args]);
  if (args[0] === "wait" && snapshotState.failWait) return Promise.reject(snapshotState.failWait);
  return Promise.resolve({});
});
const snapshot = mock.fn(() => {
  const next = snapshotState.snapshots.shift();
  assert(next, "unexpected extra snapshot");
  return Promise.resolve(next);
});

mock.module("../../lead-form/browser.js", {
  exports: {
    command,
    snapshot,
    findRole: () => Promise.resolve({}),
    getAttr: () => Promise.resolve(""),
    refsByRole: () => [],
  },
});
const { waitSnapshot } = await import("../../lead-form/helpers.js");

const page = (snapshotText: string): BrowserSnapshot => ({
  snapshot: snapshotText,
  refs: {},
});

void test("waitSnapshot waits on a DOM change between snapshots instead of re-snapshotting", async () => {
  commands.length = 0;
  snapshot.mock.resetCalls();
  snapshotState.snapshots = [page("loading"), page("loading"), page("ready")];
  const observed = await waitSnapshot((data) => data.snapshot === "ready", "ready page");
  assert.equal(observed.snapshot, "ready");
  assert.deepEqual(
    commands.map(([name]) => name),
    ["eval", "wait", "eval", "wait", "eval"],
  );
  assert.equal(snapshot.mock.callCount(), 3);
  assert.equal(commands[1]?.[1], "--fn");
});

void test("waitSnapshot treats a failed or timed-out wait as a reason to re-observe", async () => {
  commands.length = 0;
  snapshotState.failWait = new Error("Wait timed out");
  snapshotState.snapshots = [page("loading"), page("ready")];
  const observed = await waitSnapshot((data) => data.snapshot === "ready", "ready page");
  snapshotState.failWait = null;
  assert.equal(observed.snapshot, "ready");
});

void test("waitSnapshot propagates AbortError from the wait", async () => {
  commands.length = 0;
  snapshotState.failWait = Object.assign(new Error("aborted"), { name: "AbortError" });
  snapshotState.snapshots = [page("loading")];
  await assert.rejects(
    waitSnapshot(() => false, "never"),
    { name: "AbortError" },
  );
  snapshotState.failWait = null;
});

void test("a lost observer reply accepts only a fresh matching snapshot", async () => {
  const error = Object.assign(new Error("agent-browser eval failed"), {
    stdout: JSON.stringify({
      code: "outcome_unknown",
      error: "Failed to read: Resource temporarily unavailable (os error 11)",
    }),
  });
  for (const text of ["ready", "loading"]) {
    command.mock.mockImplementationOnce(() => Promise.reject(error));
    snapshotState.snapshots = [page(text)];
    const observing = waitSnapshot((data) => data.snapshot === "ready", "ready");
    if (text === "ready") assert.equal((await observing).snapshot, text);
    else await assert.rejects(observing, (reason) => reason === error);
  }
});

void test("a different observer error propagates before taking a snapshot", async () => {
  const error = new Error("eval failed");
  command.mock.mockImplementationOnce(() => Promise.reject(error));
  snapshotState.snapshots = [];
  await assert.rejects(
    waitSnapshot(() => true, "ready"),
    (reason) => reason === error,
  );
});
