import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

import { test } from "vitest";

import { assertExited } from "../helm-chart/spawn-assert.fixtures.ts";

interface ResetOptions {
  replicas?: string;
  captureExit?: number;
  operationExit?: number;
  restoreExit?: number;
  scaleExit?: number;
  forwardFailure?: boolean;
  password?: string;
  backupSuspend?: string;
  suspendCaptureExit?: number;
  activeBackup?: string;
  useRepoScripts?: boolean;
  verifyScripts?: boolean;
  args?: readonly string[];
}

interface ResetPaths {
  bin: string;
  state: string;
  events: string;
}

/** Lays out the tree reset.ts runs from: the repository itself, or a copy inside the fixture. */
function prepareResetTree(fixtureRoot: string, useRepoScripts: boolean | undefined) {
  const root = useRepoScripts ? resolve(".") : fixtureRoot;
  const here = join(root, "deploy/tester-kit");
  const bin = join(fixtureRoot, "bin");
  const state = join(fixtureRoot, "state");
  const events = join(fixtureRoot, "events");
  const directories = useRepoScripts
    ? [bin, state]
    : [
        join(root, "deploy/shared"),
        here,
        bin,
        state,
        join(root, "node_modules"),
        join(root, "apps/api"),
      ];
  for (const path of directories) mkdirSync(path, { recursive: true });
  if (!useRepoScripts) copyResetSources(root, here);
  return { here, bin, state, events };
}

function copyResetSources(root: string, here: string): void {
  for (const file of [
    "shared/proc.ts",
    "shared/secrets.ts",
    "tester-kit/reset.ts",
    "tester-kit/env.ts",
    "tester-kit/guard.ts",
  ])
    copyFileSync(resolve("deploy", file), join(root, "deploy", file));
  writeFileSync(join(here, "post-seed.sql"), "SELECT 1;\n");
}

function writeResetStubs(bin: string, verifyScripts: boolean | undefined): void {
  const stub = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/bash\nset -euo pipefail\n${body}\n`, { mode: 0o700 });
  };
  stub(
    "kubectl",
    String.raw`
printf 'kubectl %s\n' "$*" >> "$TEST_EVENTS"
case "$*" in
  'config current-context') printf 'orbstack\n' ;;
  *'get deploy/api'*'jsonpath'*) printf '%s\n' "$TEST_REPLICAS"; exit "$TEST_CAPTURE_EXIT" ;;
  *'get cronjob/backup'*'jsonpath'*) printf '%s' "$TEST_BACKUP_SUSPEND"; exit "$TEST_SUSPEND_CAPTURE_EXIT" ;;
  *'get pods'*'component=backup'*) [ -z "$TEST_ACTIVE_BACKUP" ] || printf '%s\n' "$TEST_ACTIVE_BACKUP" ;;
  *'scale deploy/api'*)
    case "$*" in *'--replicas=0'*) exit "$TEST_SCALE_EXIT" ;; *) exit "$TEST_RESTORE_EXIT" ;; esac ;;
  *'port-forward'*)
    printf 'PF_BIND_REFUSED\n' >&2
    if [ "$TEST_FORWARD_FAILURE" = 1 ]; then exit 7; fi
    exec "$TEST_NODE" -e 'setTimeout(() => {}, 30000)' ;;
esac`,
  );
  const scriptCheck = verifyScripts
    ? String.raw`
for arg in "$@"; do
  case "$arg" in
    *.ts) [ -f "$arg" ] || { printf 'missing script %s from %s\n' "$arg" "$PWD" >&2; exit 97; } ;;
  esac
done`
    : "";
  stub(
    "pnpm",
    String.raw`printf 'pnpm %s\n' "$*" >> "$TEST_EVENTS"
${scriptCheck}
case "$*" in *'prisma/operations/migrate-reset.ts'*) exit "$TEST_OPERATION_EXIT" ;; esac`,
  );
  stub(
    "lsof",
    `count=0; [ ! -f "$TEST_STATE/lsof-count" ] || count=$(cat "$TEST_STATE/lsof-count")
count=$((count + 1)); printf '%s' "$count" > "$TEST_STATE/lsof-count"
[ "$count" -gt 2 ] && [ "$TEST_FORWARD_FAILURE" = 0 ]`,
  );
  stub("sleep", "/bin/sleep 0.01");
}

function resetEnvironment(options: ResetOptions, { bin, state, events }: ResetPaths) {
  return {
    ...process.env,
    PATH: `${bin}:${process.env.PATH ?? ""}`,
    STATE_DIR: state,
    NS: "wr-tester",
    KUBECONFIG: "/dev/null",
    WR_TESTER_LOCK_OWNER: undefined,
    WR_PRE_RESET_HOOK: "",
    WR_POST_RESET_HOOK: "",
    TEST_EVENTS: events,
    TEST_STATE: state,
    TEST_NODE: process.execPath,
    TEST_REPLICAS: options.replicas ?? "3",
    TEST_CAPTURE_EXIT: String(options.captureExit ?? 0),
    TEST_OPERATION_EXIT: String(options.operationExit ?? 0),
    TEST_RESTORE_EXIT: String(options.restoreExit ?? 0),
    TEST_SCALE_EXIT: String(options.scaleExit ?? 0),
    TEST_FORWARD_FAILURE: options.forwardFailure ? "1" : "0",
    TEST_BACKUP_SUSPEND: options.backupSuspend ?? "false",
    TEST_SUSPEND_CAPTURE_EXIT: String(options.suspendCaptureExit ?? 0),
    TEST_ACTIVE_BACKUP: options.activeBackup ?? "",
  };
}

function readForwardLogs(state: string) {
  return Object.fromEntries(
    ["pf-reset-postgres.log", "pf-reset-redis.log"].map((name) => [
      name,
      existsSync(join(state, name)) ? readFileSync(join(state, name), "utf8") : null,
    ]),
  );
}

function resetFixture(options: ResetOptions) {
  mkdirSync(resolve("output"), { recursive: true });
  const fixtureRoot = mkdtempSync(resolve("output/d37-f07-reset-"));
  const { here, ...paths } = prepareResetTree(fixtureRoot, options.useRepoScripts);
  const { bin, state, events } = paths;
  writeFileSync(join(state, "secrets.env"), `DB_PASSWORD='${options.password ?? "fixture-db"}'\n`, {
    mode: 0o600,
  });
  writeResetStubs(bin, options.verifyScripts);
  try {
    const result = spawnSync(
      process.execPath,
      [join(here, "reset.ts"), ...(options.args ?? ["--yes"])],
      { encoding: "utf8", timeout: 15_000, env: resetEnvironment(options, paths) },
    );
    const calls = existsSync(events) ? readFileSync(events, "utf8") : "";
    const logs = readForwardLogs(state);
    return {
      result,
      calls,
      logs,
      unlocked: !existsSync(join(state, "mutation.lock")),
    };
  } finally {
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
}

test.each([0, 31])(
  "reset restores captured three replicas after operation exit %s",
  (operationExit) => {
    const { result, calls, unlocked } = resetFixture({
      replicas: "3",
      operationExit,
    });
    assert.equal(result.status, operationExit, result.stderr);
    assert.match(calls, /get deploy\/api.*jsonpath/u);
    assert.match(calls, /scale deploy\/api --replicas=0/u);
    assert.match(calls, /scale deploy\/api --replicas=3/u);
    assert.doesNotMatch(calls, /scale deploy\/api --replicas=1/u);
    assert.equal(unlocked, true);
  },
);

test.each(["", "invalid", "-1"])(
  "reset refuses invalid replica prestate %j before scale",
  (replicas) => {
    const { result, calls, unlocked } = resetFixture({ replicas });
    assertExited(result);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(calls, /scale deploy\/api/u);
    assert.equal(unlocked, true);
  },
);

test("failed replica read does not scale and releases owned lock", () => {
  const { result, calls, unlocked } = resetFixture({ captureExit: 17 });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(calls, /scale deploy\/api/u);
  assert.equal(unlocked, true);
});

test("failed forward retains its marker in a private log and blocks migrate", () => {
  const { result, calls, logs, unlocked } = resetFixture({
    forwardFailure: true,
  });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.match(logs["pf-reset-postgres.log"] ?? "", /PF_BIND_REFUSED/u);
  assert.match(result.stderr, /postgres.*pf-reset-postgres\.log/u);
  assert.doesNotMatch(calls, /prisma\/operations\/migrate-reset\.ts/u);
  assert.equal(unlocked, true);
});

test("empty reset password refuses before preparation and scale", () => {
  const { result, calls, unlocked } = resetFixture({ password: "" });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DB_PASSWORD/u);
  assert.doesNotMatch(calls, /db:generate|scale deploy\/api/u);
  assert.equal(unlocked, true);
});

test("restore failure remains nonzero and releases lock", () => {
  const { result, unlocked } = resetFixture({ restoreExit: 19 });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.equal(unlocked, true);
});

test.each(["0", "1"])("reset preserves captured %s replica intent", (replicas) => {
  const { result, calls, unlocked } = resetFixture({ replicas });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    calls.split("\n").filter((call) => call.includes(`scale deploy/api --replicas=${replicas}`))
      .length,
    replicas === "0" ? 2 : 1,
  );
  if (replicas === "0") assert.doesNotMatch(calls, /rollout status/u);
  assert.equal(unlocked, true);
});

test("ambiguous scale-down failure still restores captured replicas", () => {
  const { result, calls, unlocked } = resetFixture({ scaleExit: 23 });
  assert.equal(result.status, 23, result.stderr);
  assert.match(calls, /scale deploy\/api --replicas=3/u);
  assert.doesNotMatch(calls, /prisma\/operations\/migrate-reset\.ts/u);
  assert.equal(unlocked, true);
});

// The hourly tester backup dumps the same database the reset drops and reseeds.
const callIndex = (calls: string, pattern: RegExp) =>
  calls.split("\n").findIndex((call) => pattern.test(call));
const SUSPEND = /patch cronjob\/backup .*"suspend":true/u;
const RESUME = /patch cronjob\/backup .*"suspend":false/u;
const MIGRATE = /prisma\/operations\/migrate-reset\.ts/u;

test.each([0, 31])(
  "reset quiesces backups before migrate and resumes them after exit %s",
  (operationExit) => {
    const { result, calls, unlocked } = resetFixture({ operationExit });
    assert.equal(result.status, operationExit, result.stderr);
    const suspended = callIndex(calls, SUSPEND);
    const drained = callIndex(calls, /get pods .*component=backup/u);
    assert.ok(suspended >= 0, calls);
    assert.ok(suspended < drained && drained < callIndex(calls, MIGRATE));
    assert.ok(callIndex(calls, RESUME) > callIndex(calls, MIGRATE), calls);
    assert.equal(unlocked, true);
  },
);

test("reset leaves an already suspended backup CronJob suspended", () => {
  const { result, calls } = resetFixture({ backupSuspend: "true" });
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(calls, RESUME);
});

test("an unfinished backup blocks migrate and scale, then resumes backups", () => {
  const { result, calls, unlocked } = resetFixture({
    activeBackup: "pod/backup-29000000-abcde",
  });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /backup/iu);
  assert.doesNotMatch(calls, MIGRATE);
  assert.doesNotMatch(calls, /scale deploy\/api --replicas=0/u);
  assert.match(calls, RESUME);
  assert.equal(unlocked, true);
});

test("unreadable backup suspension refuses before any patch or scale", () => {
  const { result, calls, unlocked } = resetFixture({ suspendCaptureExit: 9 });
  assertExited(result);
  assert.notEqual(result.status, 0);
  assert.doesNotMatch(calls, /patch cronjob|scale deploy\/api|migrate-reset/u);
  assert.equal(unlocked, true);
});

test.each([
  {
    name: "profile seed",
    args: ["--yes"],
    expected: /prisma\/seeds\/profiles\/seed-profile-validate\/seed-profile\.ts/u,
  },
  {
    name: "crawl state seed",
    args: ["--yes", "--crawl-state", "draft", "--manifest", "manifest.json"],
    expected: /prisma\/seeds\/fixtures\/ui-crawl-state\.ts/u,
  },
])(
  "every child script path exists relative to its child working directory ($name)",
  ({ args, expected }) => {
    const { result, calls } = resetFixture({
      useRepoScripts: true,
      verifyScripts: true,
      args,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(calls, /prisma\/operations\/migrate-reset\.ts/u);
    assert.match(calls, expected);
  },
);
