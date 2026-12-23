#!/usr/bin/env node
// One-command full test run of the tester stand with evidence for performance review.
//   full-run.ts [--states returned|all|<list>] [--widths-full 1280] [--out <dir>] [--no-e2e] [--walk-args "<crawler args>"]
// Steps: start the stand when it is not running (start.ts, with the image already deployed) or when the
// collection of pg_stat_statements/auto_explain/statement log (Postgres) and V8 coverage (api) is off in
// values-tester.yaml, reset, walk --quick (all roles, 1280+375), walk --full for the chosen states
// (default: returned at 1280; "all" is the night mode, about 2 hours (7 x 16 min estimate)), the synthetic API scenario (handlers the
// crawler skips as dangerous), the human-like pass, collect api/web/postgres logs, coverage and
// statistics, build report.md, reset the stand again.
// Evidence: ~/.local/state/wr-tester/full-run-<time>/ (override with --out; a relative
// path is taken from the current directory).
// e2e (pnpm test:e2e) is not run: it needs dev-login and dev.runtimeTarget on a source run (weeklyreport_e2e), the stand uses SAML;
// the e2e step only writes e2e.txt with this reason, and --no-e2e skips that note. Browser checks on the stand are walk.ts and this script.
import { appendFileSync, closeSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { clock, timestamp } from "../shared/clock.ts";
import {
  capture,
  check,
  exit,
  fail,
  main,
  optionValue,
  output,
  pause,
  pipeline,
  run,
  say,
  withCleanup,
} from "../shared/proc.ts";
import { APP_PORT, HERE, NS, REPO, STATE_DIR } from "./env.ts";
import { hookPost, hookPre, kubectlToFile, psql } from "./full-run-collect.ts";
import { testerGuard, testerLock, testerUnlock } from "./guard.ts";

const USAGE_STATUS = 2;
const ALL_STATES = "draft,submitted,returned,published,archived,closed,reopened";
const MEMORY_ATTEMPTS = 60;
const MEMORY_WAIT = 30;
const MIN_FREE_PERCENT = 15;
const HEALTH_ATTEMPTS = 60;
const HEALTH_WAIT = 2;
const ROTATE_WAIT = 2;
const RATE_WINDOW_WAIT = 70;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

interface Options {
  states: string;
  widths: string;
  out: string;
  e2e: boolean;
  walkArgs: string[];
}

type ValueFlag = "out" | "states" | "widths";

const VALUE_FLAGS: ReadonlyMap<string, ValueFlag> = new Map([
  ["--states", "states"],
  ["--widths-full", "widths"],
  ["--out", "out"],
]);

function usage(): never {
  const flags =
    '[--states returned|all|<list>] [--widths-full 1280] [--out <dir>] [--no-e2e] [--walk-args "..."]';
  return fail(`Usage: ${process.argv[1] ?? ""} ${flags}`, USAGE_STATUS);
}

function parseFlag(options: Options, flag: string, rest: string[]): Options {
  const key = VALUE_FLAGS.get(flag);
  if (key) return { ...options, [key]: optionValue(rest.shift(), `${flag} needs a value`) };
  if (flag === "--no-e2e") return { ...options, e2e: false };
  if (flag === "--walk-args") {
    // pilot: e.g. "--roles lead --max-pages 3"
    const value = optionValue(rest.shift(), "--walk-args needs a value");
    const line = value.split("\n")[0] ?? "";
    return { ...options, walkArgs: line.split(/[ \t]+/u).filter(Boolean) };
  }
  return usage();
}

function parseArguments(args: readonly string[]): Options {
  let options: Options = {
    states: "returned",
    widths: "1280",
    out: "",
    e2e: true,
    walkArgs: [],
  };
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    options = parseFlag(options, flag, rest);
  }
  if (options.states === "all") return { ...options, states: ALL_STATES };
  return options;
}

const context = { directory: "" };

const note = (line: string): void => {
  say(line);
  appendFileSync(`${context.directory}/timings.txt`, `${line}\n`);
};

const phase = (message: string): void => {
  note(`${clock()} ${message}`);
};

// Wait until at least 15 percent of memory is free.
async function memoryWait(): Promise<void> {
  for (let attempt = 0; attempt < MEMORY_ATTEMPTS; attempt += 1) {
    const pressure = await output("memory_pressure", []);
    const line = pressure.split("\n").find((text) => text.includes("free percentage"));
    const free = line?.trim().split(/\s+/u)[4]?.replace("%", "") ?? "";
    if (Number(free || "100") >= MIN_FREE_PERCENT) return;
    say(`Memory free ${free}%, waiting`);
    await pause(MEMORY_WAIT);
  }
}

const script = (name: string, ...args: string[]): Promise<number> =>
  run("node", [`${HERE}/${name}.ts`, ...args]);

async function mustPass(status: Promise<number>): Promise<void> {
  const code = await status;
  if (code !== 0) exit(code);
}

const resetStand = (): Promise<void> => mustPass(script("reset", "--yes"));

async function quiet(args: readonly string[]): Promise<boolean> {
  return (await run("kubectl", args, { stdout: "ignore", stderr: "ignore" })) === 0;
}

// The stand runs and collects: otherwise start.ts brings it up with the image that is deployed now
// (a registry image of this commit may not exist yet), or with its default image when nothing is deployed.
async function collectionOn(): Promise<boolean> {
  const show = psql("-c", "SHOW shared_preload_libraries");
  const libraries = await capture("kubectl", show, { stderr: "ignore" });
  const loaded = /pg_stat_statements.*auto_explain/u;
  if (libraries.status !== 0) return false;
  if (!libraries.text.split("\n").some((line) => loaded.test(line))) {
    return false;
  }
  const printenv = "exec deploy/api -c api -- printenv NODE_V8_COVERAGE";
  return quiet(["-n", NS, ...printenv.split(" ")]);
}

async function deployedImage(): Promise<string> {
  const path = 'jsonpath={.spec.template.spec.containers[?(@.name=="api")].image}';
  const args = ["-n", NS, "get", "deploy/api", "-o", path];
  const result = await capture("kubectl", args, { stderr: "ignore" });
  return result.text;
}

async function ensureStand(): Promise<void> {
  if (await collectionOn()) return;
  const image = await deployedImage();
  const marker = image.lastIndexOf("/api:");
  const registry = marker === -1 ? image : image.slice(0, marker);
  const tag = image.slice(image.lastIndexOf(":") + 1);
  const args = image ? ["--registry", registry, "--tag", tag] : [];
  phase(`start the stand (start.ts ${args.join(" ")})`);
  await mustPass(script("start", ...args));
  if (!(await collectionOn())) {
    fail("Collection is still off after start.ts: check values-tester.yaml");
  }
}

async function awaitHealth(): Promise<void> {
  const url = `http://localhost:${APP_PORT}/health/ready`;
  const probe = ["-s", "-o", "/dev/null", "-w", "%{http_code}", url];
  for (let attempt = 0; attempt < HEALTH_ATTEMPTS; attempt += 1) {
    if ((await capture("curl", probe)).text === "200") break;
    await pause(HEALTH_WAIT);
  }
}

async function freshStand(): Promise<void> {
  phase("reset to the demo seed");
  await memoryWait();
  await resetStand();
  await hookPost();
  const rotate = psql("-c", "SELECT pg_rotate_logfile()");
  await check("kubectl", rotate, { stdout: "ignore" });
  await pause(ROTATE_WAIT);
  await awaitHealth();
}

async function walks(options: Options): Promise<void> {
  const { states, widths, walkArgs } = options;
  phase("walk --quick (all roles, 1280 + 375)");
  await memoryWait();
  const quick = ["--quick", "--out", `${context.directory}/quick`];
  if ((await script("walk", ...quick, ...walkArgs)) !== 0) {
    phase("quick walk exited non-zero");
  }
  phase("quick walk done; waiting for the rate-limit window");
  await pause(RATE_WINDOW_WAIT);
  phase(`walk --full (states ${states}, widths ${widths})`);
  await memoryWait();
  const full = ["--full", "--states", states, "--widths", widths];
  const out = ["--out", `${context.directory}/full`];
  if ((await script("walk", ...full, ...out, ...walkArgs)) !== 0) {
    phase("full walk exited non-zero");
  }
}

// The scenario writes to the stand, so it runs only under the lock; testerLock
// reports why it could not be taken.
async function runScenario(out: string): Promise<void> {
  const inherited = process.env.WR_TESTER_LOCK_OWNER;
  const locked = testerLock();
  if (locked !== 0) exit(locked);
  await withCleanup(
    async () => {
      const node = [
        "--experimental-strip-types",
        "scripts/ui-crawl/report/scenario.ts",
        ...["--url", `http://localhost:${APP_PORT}`],
        ...["--secrets", `${STATE_DIR}/secrets.env`, "--out", out],
      ];
      const status = await pipeline(
        ["node", node, { cwd: REPO }],
        ["tee", [`${out}/scenario.log`]],
      );
      if (status !== 0) exit(status);
    },
    (status) => {
      testerUnlock();
      if (!inherited) delete process.env.WR_TESTER_LOCK_OWNER;
      return Promise.resolve(status);
    },
  );
}

async function scenario(): Promise<void> {
  phase(
    "synthetic API scenario (handlers the crawler skips as dangerous, run on the freshly reset stand)",
  );
  await memoryWait();
  const out = `${context.directory}/scenarios`;
  mkdirSync(out, { recursive: true });
  try {
    await runScenario(out);
  } catch {
    phase("scenario exited non-zero");
  }
  // the scenario wrote: collect its api segment and return to the demo seed
  await resetStand();
}

async function humanPass(): Promise<void> {
  phase("human-like pass (dogfood.ts, 4 roles, Jev as second judge)");
  await memoryWait();
  const jev = process.env.TYPESAFE_API_KEY ? [] : ["--no-jev"];
  if (jev.length > 0) note("TYPESAFE_API_KEY not set: Jev skipped");
  const out = ["--out", `${context.directory}/dogfood`];
  if ((await script("dogfood", ...out, ...jev)) !== 0) {
    phase("dogfood exited non-zero");
  }
}

// e2e takes E2E_BASE_URL, but it still signs in through dev-login, calls dev.runtimeTarget and resets
// its own database; the SAML stand has none of these.
function e2eNote(enabled: boolean): void {
  phase("e2e");
  if (!enabled) return;
  const reason =
    "skipped: e2e needs dev auth and dev.runtimeTarget (the stand uses SAML); E2E_BASE_URL only retargets a dev-mode app";
  say(reason);
  writeFileSync(`${context.directory}/e2e.txt`, `${reason}\n`);
}

async function collectLogs(): Promise<void> {
  phase("collect logs");
  const logs = `${context.directory}/logs`;
  mkdirSync(logs, { recursive: true });
  const collect = (args: string, file: string, errors: "ignore" | "merge") =>
    kubectlToFile(["-n", NS, ...args.split(" ")], `${logs}/${file}`, errors);
  await collect("logs deploy/web", "web.log", "merge");
  await collect("logs statefulset/postgres", "postgres-stderr.log", "merge");
  const runLog = "exec postgres-0 -- cat /var/lib/postgresql/data/pgdata/log/wr-run.log";
  await collect(runLog, "postgres-wr-run.log", "ignore");
  await collect("logs deploy/edge", "edge.log", "merge");
}

async function analyze(): Promise<void> {
  phase("analysis");
  const procedures = openSync(`${context.directory}/procedures.json`, "w");
  const list = ["exec", "tsx", "scripts/list-procedures.ts"];
  await check("pnpm", list, { cwd: `${REPO}/apps/api`, stdout: procedures });
  closeSync(procedures);
  process.chdir(REPO);
  const report = ["--experimental-strip-types", "scripts/full-run/analyze.ts"];
  await check("node", [...report, context.directory]);
}

const seconds = (): number => Math.floor(Date.now() / MS_PER_SECOND);

async function fullRun(options: Options): Promise<void> {
  // Resolved once against the caller's directory: the scenario and the analysis
  // run with the repository as their base.
  context.directory = resolve(options.out || `${STATE_DIR}/full-run-${timestamp()}`);
  process.env.WR_RUN_DIR = context.directory;
  mkdirSync(context.directory, { recursive: true });
  const start = seconds();

  await ensureStand();
  const guard = await testerGuard();
  if (guard !== 0) exit(guard);
  const self = `${HERE}/full-run.ts`;
  process.env.WR_PRE_RESET_HOOK = `node '${self}' hook-pre`;
  process.env.WR_POST_RESET_HOOK = `node '${self}' hook-post`;

  phase("observability settings are on (values-tester.yaml)");
  await freshStand();
  await walks(options);
  await scenario();
  await humanPass();
  e2eNote(options.e2e);
  await collectLogs();
  phase("final reset (collects the last api segment)");
  await resetStand();
  delete process.env.WR_PRE_RESET_HOOK;
  delete process.env.WR_POST_RESET_HOOK;
  await analyze();
  phase(`total ${Math.floor((seconds() - start) / SECONDS_PER_MINUTE)} min`);
  say(`Full run report: ${context.directory}/report.md`);
}

await main(async () => {
  const [command] = process.argv.slice(2);
  if (command === "hook-pre") await hookPre();
  else if (command === "hook-post") await hookPost();
  else await fullRun(parseArguments(process.argv.slice(2)));
});
