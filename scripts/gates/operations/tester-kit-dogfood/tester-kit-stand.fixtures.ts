import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { onTestFinished } from "vitest";

// A sealed stand for one script run: PATH holds only the stubs written here, so
// a command without a stub cannot reach a real tool and fails the test instead.
// Stubs append one record per call: the name and each argument, kept apart.
const PREAMBLE = String.raw`#!/bin/sh
rec() { r=$(printf '%s\037' "$@"); printf '%s\036' "$r" >> "$PROBE_LOG"; }
bump() { n=0; [ -f "$ROOT/$1" ] && n=$(/bin/cat "$ROOT/$1"); n=$((n + 1)); echo "$n" > "$ROOT/$1"; }
unexpected() { rec unexpected "$@"; exit 97; }
`;

const RUN_TIMEOUT = 25_000;
/** Mode for the command stubs so the shell can run them. */
const EXECUTABLE_MODE = 0o755;

export type Call = readonly string[];

interface StandRunResult {
  calls: Call[];
  pid: number;
  output: (string | null)[];
  stdout: string;
  stderr: string;
  status: number | null;
  signal: NodeJS.Signals | null;
  error?: Error;
}

export interface Stand {
  root: string;
  bin: string;
  state: string;
  stub: (name: string, body: string) => void;
  run: (
    script: string,
    args?: readonly string[],
    environment?: Record<string, string>,
  ) => StandRunResult;
  remove: () => void;
}

interface StandPaths {
  root: string;
  bin: string;
  state: string;
  log: string;
}

interface ScriptInvocation {
  script: string;
  args: readonly string[];
  environment: Record<string, string>;
}

function prepareStandPaths(): StandPaths {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "tester-kit-stand-")));
  const bin = join(root, "bin");
  const state = join(root, "state");
  const log = join(root, "calls.log");
  for (const directory of [bin, state, join(root, "home")]) {
    mkdirSync(directory);
  }
  writeFileSync(log, "");
  return { root, bin, state, log };
}

const readCalls = (log: string): Call[] =>
  readFileSync(log, "utf8")
    .split("\u{1E}")
    .filter(Boolean)
    .map((record) => record.split("\u{1F}").slice(0, -1));

function runScript(
  { root, bin, state, log }: StandPaths,
  { script, args, environment }: ScriptInvocation,
): StandRunResult {
  writeFileSync(log, "");
  const result = spawnSync(process.execPath, [resolve("deploy/tester-kit", script), ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: RUN_TIMEOUT,
    env: {
      PATH: bin,
      HOME: join(root, "home"),
      STATE_DIR: state,
      KUBECONFIG: "/dev/null",
      DOCKER_HOST: "unix:///nonexistent/docker.sock",
      TZ: "UTC",
      ROOT: root,
      PROBE_LOG: log,
      ...environment,
    },
  });
  assert.notEqual(result.status, null, "the script did not exit on its own");
  assert.doesNotMatch(result.stderr, /command not found/u);
  const recorded = readCalls(log);
  assert.deepEqual(
    recorded.filter(([name]) => name === "unexpected"),
    [],
  );
  return { ...result, calls: recorded };
}

export function createStand(): Stand {
  const paths = prepareStandPaths();
  const { root, bin, state } = paths;

  const stub = (name: string, body: string): void => {
    const file = join(bin, name);
    writeFileSync(file, `${PREAMBLE}rec '${name}' "$@"\n${body}\n`);
    chmodSync(file, EXECUTABLE_MODE);
  };
  // `pause()` is the external `sleep`: the stub records the wait and returns.
  stub("sleep", "exit 0");

  const run: Stand["run"] = (script, args = [], environment = {}) =>
    runScript(paths, { script, args, environment });

  const remove = (): void => {
    rmSync(root, { recursive: true, force: true });
  };

  return { root, bin, state, stub, run, remove };
}

/** A stand for the current test: its temporary tree is removed when the test finishes. */
export function createTestStand(create: () => Stand = createStand): Stand {
  const stand = create();
  onTestFinished(() => {
    stand.remove();
  });
  return stand;
}

export const named = (calls: readonly Call[], name: string): Call[] =>
  calls.filter(([command]) => command === name).map((call) => call.slice(1));
