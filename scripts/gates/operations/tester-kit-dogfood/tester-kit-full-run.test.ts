import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { test, vi } from "vitest";

import { createFullRunStand, steps } from "./tester-kit-full-run.fixtures.ts";
import { createTestStand, named } from "./tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

const SELF = resolve("deploy/tester-kit/full-run.ts");
const ALL_STATES = "draft,submitted,returned,published,archived,closed,reopened";

const setup = () => {
  const stand = createTestStand(createFullRunStand);
  const out = join(stand.root, "run");
  const run = (args: string[] = [], environment: Record<string, string> = {}) =>
    stand.run("full-run.ts", ["--out", out, ...args], environment);
  const read = (file: string) => readFileSync(join(out, file), "utf8");
  const holdLock = (owner: string) => {
    mkdirSync(join(stand.state, "mutation.lock"));
    writeFileSync(join(stand.state, "mutation.lock/owner"), `${owner}\n`);
  };
  const lockOwner = () => readFileSync(join(stand.state, "mutation.lock/owner"), "utf8");
  return { holdLock, lockOwner, out, read, run, stand };
};

test("the whole run: every step in order with its waits", () => {
  const { out, read, run, stand } = setup();
  const result = run();

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(steps(result.calls, out), [
    "memory_pressure",
    "reset.ts --yes",
    "sleep 2",
    "curl",
    "memory_pressure",
    "walk.ts --quick --out RUN/quick",
    "sleep 70",
    "memory_pressure",
    "walk.ts --full --states returned --widths 1280 --out RUN/full",
    "memory_pressure",
    "--experimental-strip-types scripts/ui-crawl/report/scenario.ts --url http://localhost:8080 " +
      `--secrets ${stand.state}/secrets.env --out RUN/scenarios`,
    "reset.ts --yes",
    "memory_pressure",
    "dogfood.ts --out RUN/dogfood --no-jev",
    "reset.ts --yes",
    "pnpm exec tsx scripts/list-procedures.ts",
    "--experimental-strip-types scripts/full-run/analyze.ts RUN",
  ]);
  assert.equal(read("scenarios/scenario.log"), "scenario output\n");
  assert.equal(read("procedures.json"), "[]\n");
  assert.match(read("e2e.txt"), /^skipped: e2e needs dev auth/u);
  assert.match(read("timings.txt"), /TYPESAFE_API_KEY not set: Jev skipped/u);
  assert.match(read("timings.txt"), /^\d\d:\d\d:\d\d total 0 min$/mu);
  assert.ok(result.stdout.includes(`Full run report: ${out}/report.md`));
  assert.equal(existsSync(join(stand.state, "mutation.lock")), false);
});

test("the cluster commands of a run, in order", () => {
  const { run } = setup();
  const result = run();
  const label = (line: string) => line.replace(/SELECT json_build_object.*/su, "SNAPSHOT");
  const psql =
    "-n wr-tester exec -i postgres-0 -- psql -U weeklyreport -d weeklyreport_e2e -v ON_ERROR_STOP=1 -Atq -c";
  const lines = named(result.calls, "kubectl").map((args) => label(args.join(" ")));

  assert.deepEqual(lines.slice(0, 3), [
    `${psql} SHOW shared_preload_libraries`,
    "-n wr-tester exec deploy/api -c api -- printenv NODE_V8_COVERAGE",
    "config current-context",
  ]);
  assert.match(lines[3] ?? "", /^--context=orbstack -n wr-tester exec deploy\/api -- node -e/u);
  // The reset stub runs no hooks here: what follows is full-run's own.
  assert.deepEqual(lines.slice(4), [
    `${psql} CREATE EXTENSION IF NOT EXISTS pg_stat_statements -c SELECT pg_stat_statements_reset() -c SELECT pg_stat_reset()`,
    `${psql} SELECT pg_rotate_logfile()`,
    "-n wr-tester logs deploy/web",
    "-n wr-tester logs statefulset/postgres",
    "-n wr-tester exec postgres-0 -- cat /var/lib/postgresql/data/pgdata/log/wr-run.log",
    "-n wr-tester logs deploy/edge",
  ]);
});

test("logs are collected from the four sources", () => {
  const { read, run } = setup();
  const result = run([], { LOGS_STATUS: "1" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(read("logs/web.log"), "log deploy/web\nlog error\n");
  assert.equal(read("logs/postgres-stderr.log"), "log statefulset/postgres\nlog error\n");
  assert.equal(read("logs/postgres-wr-run.log"), "run log\n");
  assert.equal(read("logs/edge.log"), "log deploy/edge\nlog error\n");
});

test("reset hooks are set for all three resets and cleared before analysis", () => {
  const { out, run } = setup();
  const result = run();
  const hooks = [`node '${SELF}' hook-pre`, `node '${SELF}' hook-post`, out];
  const resets = named(result.calls, "reset-env");

  assert.deepEqual(resets, [
    [...hooks, ""],
    [...hooks, ""],
    [...hooks, ""],
  ]);
  assert.deepEqual(named(result.calls, "pnpm-env"), [[resolve("apps/api"), ""]]);
  assert.deepEqual(named(result.calls, "analyze-env"), [[resolve("."), ""]]);
});

test("the hook commands work when reset runs them", () => {
  const { out, read, run } = setup();
  const result = run([], { RUN_HOOKS: "1" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(read(".seg"), "3\n");
  assert.ok(existsSync(join(out, "segments/stats-02.json")));
});

test("flags reach the walks; --no-e2e writes no note", () => {
  const { out, run } = setup();
  const result = run(
    [
      ...["--states", "all", "--widths-full", "1280,375", "--no-e2e"],
      ...["--walk-args", " --roles lead\t--max-pages 3\nignored"],
    ],
    { TYPESAFE_API_KEY: "fake-key" },
  );
  const lines = steps(result.calls, out);
  const tail = "--roles lead --max-pages 3";

  assert.equal(result.status, 0, result.stderr);
  assert.ok(lines.includes(`walk.ts --quick --out RUN/quick ${tail}`));
  assert.ok(
    lines.includes(
      `walk.ts --full --states ${ALL_STATES} --widths 1280,375 --out RUN/full ${tail}`,
    ),
  );
  assert.ok(lines.includes("dogfood.ts --out RUN/dogfood"));
  assert.equal(existsSync(join(out, "e2e.txt")), false);
});

test("a custom state list is passed through", () => {
  const { out, run } = setup();
  const result = run(["--states", "draft,closed"]);

  assert.ok(
    steps(result.calls, out).includes(
      "walk.ts --full --states draft,closed --widths 1280 --out RUN/full",
    ),
  );
});

test.each([
  [["--bogus"], 2, /Usage: .*--states returned\|all/u],
  [["--states"], 1, /--states needs a value/u],
  [["--widths-full", ""], 1, /--widths-full needs a value/u],
  [["--out"], 1, /--out needs a value/u],
  [["--walk-args"], 1, /--walk-args needs a value/u],
])("arguments %j exit %s before any tool", (args, status, message) => {
  const { stand } = setup();
  const result = stand.run("full-run.ts", args);

  assert.equal(result.status, status);
  assert.match(result.stderr, message);
  assert.deepEqual(result.calls, []);
});

test("the evidence directory defaults to STATE_DIR", () => {
  const { stand } = setup();
  const result = stand.run("full-run.ts", []);
  const directory = named(result.calls, "reset-env")[0]?.[2] ?? "";

  assert.equal(result.status, 0, result.stderr);
  assert.ok(directory.startsWith(`${stand.state}/full-run-`), directory);
});

test.each([
  [{ IMAGE: "registry:5000/wr/api:abc" }, ["--registry", "registry:5000/wr", "--tag", "abc"]],
  [{ IMAGE: "", COVERAGE_STATUS: "0" }, []],
])("collection off with %j starts the stand first", (environment, args) => {
  const { out, read, run } = setup();
  const result = run([], { COLLECTION_OFF: "1", ...environment });
  const lines = steps(result.calls, out);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(lines[0], ["start.ts", ...args].join(" "));
  assert.match(read("timings.txt"), /start the stand \(start\.ts /u);
});

test.each([
  [{ COLLECTION_OFF: "1", START_STATUS: "5" }, 5, /^$/u],
  [{ COLLECTION_OFF: "1", KEEP_OFF: "1" }, 1, /Collection is still off/u],
  [{ COVERAGE_STATUS: "1" }, 1, /Collection is still off/u],
])("stand that cannot collect %j exits %s", (environment, status, message) => {
  const { run } = setup();
  const result = run([], environment);

  assert.equal(result.status, status);
  assert.match(result.stderr, message);
  assert.deepEqual(named(result.calls, "reset-env"), []);
});

test.each([
  [{ CONTEXT: "shared-staging" }, 1],
  [{ GUARD_STATUS: "8" }, 8],
])("the target guard %j stops before any reset", (environment, status) => {
  const { run } = setup();
  const result = run([], environment);

  assert.equal(result.status, status);
  assert.deepEqual(named(result.calls, "reset-env"), []);
});

test("low memory and an unhealthy api are waited for", () => {
  const { out, run } = setup();
  const result = run([], { LOW_MEMORY: "2", UNHEALTHY: "2" });
  const lines = steps(result.calls, out);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(lines.slice(0, 11), [
    ...["memory_pressure", "sleep 30", "memory_pressure", "sleep 30"],
    ...["memory_pressure", "reset.ts --yes", "sleep 2"],
    ...["curl", "sleep 2", "curl", "sleep 2"],
  ]);
  assert.match(result.stdout, /Memory free 9%, waiting/u);
});

test("waits give up after 60 attempts and the run goes on", () => {
  const { out, run } = setup();
  const result = run([], { LOW_MEMORY: "60", UNHEALTHY: "999" });
  const lines = steps(result.calls, out);
  const reset = lines.indexOf("reset.ts --yes");

  assert.equal(result.status, 0, result.stderr);
  assert.equal(lines.slice(0, reset).filter((l) => l === "sleep 30").length, 60);
  assert.equal(lines.filter((l) => l === "curl").length, 60);
});

test("walk and dogfood failures are only noted", () => {
  const { read, run } = setup();
  const result = run([], { WALK_STATUS: "1", DOGFOOD_STATUS: "1" });

  assert.equal(result.status, 0, result.stderr);
  for (const text of ["quick walk", "full walk", "dogfood"]) {
    assert.match(read("timings.txt"), new RegExp(`${text} exited non-zero`, "u"));
  }
});

test.each([
  [{ FAIL_RESET: "1" }, 1],
  [{ FAIL_RESET: "2" }, 2],
  [{ FAIL_RESET: "3" }, 3],
])("a failed reset %j ends the run with its status", (environment, count) => {
  const { run } = setup();
  const result = run([], environment);

  assert.equal(result.status, 6);
  assert.equal(named(result.calls, "reset-env").length, count);
  assert.deepEqual(named(result.calls, "pnpm-env"), []);
});

test.each([
  [{ PNPM_STATUS: "3" }, 3, 0],
  [{ ANALYZE_STATUS: "4" }, 4, 1],
])("a failed analysis %j", (environment, status, analyses) => {
  const { run } = setup();
  const result = run([], environment);

  assert.equal(result.status, status);
  assert.equal(named(result.calls, "analyze-env").length, analyses);
});

test("the scenario runs under the tester lock of this process", () => {
  const { run } = setup();
  const result = run();
  const [directory, owner, parent] = named(result.calls, "scenario-env")[0] ?? [];

  assert.equal(directory, resolve("."));
  assert.match(owner ?? "", /^\d+$/u);
  assert.equal(owner, parent);
  assert.equal(named(result.calls, "reset-env")[1]?.[3], "");
});

test.each([{ SCENARIO_STATUS: "1" }, { TERMINATE: "1" }])(
  "the lock is released after %j",
  (environment) => {
    const { read, run, stand } = setup();
    const result = run([], environment);
    const terminated = "TERMINATE" in environment;

    assert.equal(result.status, terminated ? 143 : 0, result.stderr);
    assert.match(read("timings.txt"), /scenario exited non-zero/u);
    assert.equal(existsSync(join(stand.state, "mutation.lock")), false);
    assert.equal(named(result.calls, "reset-env").length, terminated ? 1 : 3);
  },
);

// Whether the scenario runs on a busy lock is a known defect, not asserted here.
test("a busy tester lock is reported and left to its owner", () => {
  const { holdLock, lockOwner, run } = setup();
  holdLock("4242");
  const result = run();

  assert.match(result.stderr, /Tester stand is busy/u);
  assert.equal(lockOwner(), "4242\n");
});

test("a valid inherited lock is used and left in place", () => {
  const { holdLock, lockOwner, run } = setup();
  holdLock(String(process.pid));
  const result = run([], { WR_TESTER_LOCK_OWNER: String(process.pid) });

  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stderr, /tester lock|busy/u);
  assert.equal(named(result.calls, "scenario-env")[0]?.[1], String(process.pid));
  assert.equal(named(result.calls, "reset-env")[1]?.[3], String(process.pid));
  assert.equal(lockOwner(), `${process.pid}\n`);
});
