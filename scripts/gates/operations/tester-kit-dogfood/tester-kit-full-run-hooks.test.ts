import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { test, vi } from "vitest";

import { createFullRunStand } from "./tester-kit-full-run.fixtures.ts";
import { createTestStand, named } from "./tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

const setup = () => {
  const stand = createTestStand(createFullRunStand);
  const out = join(stand.root, "run");
  mkdirSync(out);
  const hook = (name: string, environment: Record<string, string> = {}) =>
    stand.run("full-run.ts", [name], { WR_RUN_DIR: out, ...environment });
  const read = (file: string) => readFileSync(join(out, file), "utf8");
  return { hook, out, read, stand };
};

const PSQL = [
  ..."-n wr-tester exec -i postgres-0 -- psql".split(" "),
  ..."-U weeklyreport -d weeklyreport_e2e -v ON_ERROR_STOP=1 -Atq".split(" "),
];
const CREATE = "CREATE EXTENSION IF NOT EXISTS pg_stat_statements";
const API = "-n wr-tester exec deploy/api -c api --";

test("hook-pre collects one segment in order", () => {
  const { hook, out, read } = setup();
  const result = hook("hook-pre");
  const kubectl = named(result.calls, "kubectl");
  const lines = kubectl.map((args) => args.join(" "));
  const restart = `-n wr-tester get pod -l app.kubernetes.io/component=api -o jsonpath={.items[0].status.containerStatuses[?(@.name=="api")].restartCount}`;

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(kubectl[0], [...PSQL, "-c", CREATE]);
  assert.match(lines[1] ?? "", /json_build_object/u);
  assert.equal(lines[2], "-n wr-tester logs deploy/api -c api");
  assert.match(lines[3] ?? "", /exec deploy\/api -c api -- node -e fetch/u);
  assert.deepEqual(lines.slice(4), [
    restart,
    `${API} sh -c kill -TERM 1`,
    restart,
    `${API} tar cf - -C /app/data/pdfs/cov .`,
    `${API} sh -c rm -rf /app/data/pdfs/cov/*`,
  ]);
  assert.deepEqual(named(result.calls, "node"), [
    [
      "--experimental-strip-types",
      "scripts/full-run/explain.ts",
      join(out, "segments/explain-00.json"),
    ],
  ]);
  assert.deepEqual(named(result.calls, "tar"), [["xf", "-", "-C", join(out, "segments/cov-00")]]);
  assert.equal(read("segments/stats-00.json"), '{"statements":[]}\n');
  assert.equal(read("segments/api-00.log"), "log deploy/api\nlog error\n");
  assert.equal(read("segments/metrics-00.txt"), "metric 1\n");
  assert.match(result.stdout, /Segment 00 collected: 1 coverage files/u);
  assert.equal(read(".seg"), "1\n");
});

test("segments are numbered from the counter file", () => {
  const { hook, out, read } = setup();
  writeFileSync(join(out, ".seg"), "7\n");
  const result = hook("hook-pre");

  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(join(out, "segments/stats-07.json")));
  assert.equal(read(".seg"), "8\n");
});

test("an explain failure is only reported; a logs failure is ignored", () => {
  const { hook } = setup();
  const result = hook("hook-pre", { EXPLAIN_STATUS: "1", LOGS_STATUS: "1" });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /explain failed for segment 00/u);
});

test("a failed statistics snapshot stops before coverage with its status", () => {
  const { hook, out } = setup();
  const result = hook("hook-pre", { STATS_STATUS: "9" });

  assert.equal(result.status, 9);
  assert.deepEqual(readdirSync(join(out, "segments/cov-00")), []);
  assert.equal(named(result.calls, "kubectl").length, 2);
});

test("the restart and the coverage copy are polled", () => {
  const { hook } = setup();
  const result = hook("hook-pre", { RESTART_AFTER: "3", TAR_FAILS: "2" });

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(named(result.calls, "sleep").flat(), ["1", "1", "2", "2"]);
});

test("polling gives up after 60 attempts each", () => {
  const { hook } = setup();
  const result = hook("hook-pre", { RESTART_AFTER: "999", TAR_FAILS: "999" });
  const waits = named(result.calls, "sleep").flat();

  assert.equal(result.status, 0, result.stderr);
  assert.equal(waits.filter((wait) => wait === "1").length, 60);
  assert.equal(waits.filter((wait) => wait === "2").length, 60);
  assert.match(result.stdout, /0 coverage files/u);
});

test("hook-post recreates the extension and resets the statistics", () => {
  const { hook } = setup();
  const result = hook("hook-post");

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(named(result.calls, "kubectl"), [
    [
      ...PSQL,
      ...["-c", CREATE],
      ...["-c", "SELECT pg_stat_statements_reset()"],
      ...["-c", "SELECT pg_stat_reset()"],
    ],
  ]);
});

test("hook-post fails with the status of psql", () => {
  const { hook } = setup();
  assert.equal(hook("hook-post", { HOOK_POST_STATUS: "3" }).status, 3);
});

test("hook-pre without a run directory fails before any tool", () => {
  const { stand } = setup();
  const result = stand.run("full-run.ts", ["hook-pre"]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /WR_RUN_DIR: unbound variable/u);
  assert.deepEqual(result.calls, []);
});
