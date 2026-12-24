import assert from "node:assert/strict";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";

import {
  AGENT_BROWSER_VERSION,
  assertAgentBrowserVersion,
  type BrowserCommand,
  verifyBrowserAlive,
} from "./agent-browser-version.js";

void test("only the exact pinned agent-browser version is accepted", () => {
  assert.doesNotThrow(() => {
    assertAgentBrowserVersion(`agent-browser ${AGENT_BROWSER_VERSION}\n`);
  });
  assert.doesNotThrow(() => {
    assertAgentBrowserVersion(AGENT_BROWSER_VERSION);
  });
  for (const output of [
    "agent-browser 0.38.2\n",
    "agent-browser 0.39.2-rc.1\n",
    "agent-browser 10.39.0",
    "",
  ]) {
    assert.throws(
      () => {
        assertAgentBrowserVersion(output);
      },
      (error: unknown) =>
        error instanceof Error &&
        error.message.startsWith(`E2E requires agent-browser ${AGENT_BROWSER_VERSION}, found "`),
    );
  }
});

const OK = '{"success":true}';
const DEAD = /The browser is not alive/u;

function recordingBrowser(answer: (verb: string) => string) {
  const verbs: string[] = [];
  const run: BrowserCommand = (args) => {
    const verb = args.includes("open") ? "open" : "close";
    verbs.push(verb);
    return Promise.resolve().then(() => answer(verb));
  };
  return { verbs, run };
}

const signal = new AbortController().signal;

void test("a live browser opens a blank page and closes it", async () => {
  const browser = recordingBrowser(() => OK);
  await verifyBrowserAlive(signal, browser.run);
  assert.deepEqual(browser.verbs, ["open", "close"]);
});

void test("a browser that cannot open a page stops the run and is closed", async () => {
  for (const failure of ['{"success":false}', "not json", "null"]) {
    const browser = recordingBrowser((verb) => (verb === "open" ? failure : OK));
    await assert.rejects(verifyBrowserAlive(signal, browser.run), DEAD);
    assert.deepEqual(browser.verbs, ["open", "close"]);
  }
});

void test("the reason of a dead browser survives a failed close", async () => {
  const browser = recordingBrowser((verb) => {
    throw new Error(`${verb} timed out`);
  });
  await assert.rejects(
    verifyBrowserAlive(signal, browser.run),
    (error: unknown) =>
      error instanceof Error &&
      error.cause instanceof Error &&
      error.cause.message === "open timed out",
  );
});

void test("a browser that cannot close its session stops the run", async () => {
  const browser = recordingBrowser((verb) => (verb === "open" ? OK : '{"success":false}'));
  await assert.rejects(verifyBrowserAlive(signal, browser.run), /agent-browser command failed/u);
});

void test("the default runner calls the CLI with its own configuration", async () => {
  const directory = await mkdtemp(join(tmpdir(), "alive-stub-"));
  const calls = join(directory, "calls");
  const saved = process.env.PATH;
  try {
    const stub = join(directory, "agent-browser");
    await writeFile(stub, `#!/bin/sh\necho "$@" >> '${calls}'\necho '${OK}'\n`);
    await chmod(stub, 0o755);
    process.env.PATH = `${directory}${delimiter}${saved ?? ""}`;
    await verifyBrowserAlive(signal);
    assert.match(
      await readFile(calls, "utf8"),
      /^--config \S+ --session e2e-alive-\S+ --json open about:blank\n--config \S+ --session e2e-alive-\S+ --json close\n$/u,
    );
  } finally {
    process.env.PATH = saved;
    await rm(directory, { recursive: true, force: true });
  }
});
