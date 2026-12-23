#!/usr/bin/env node
// Guarded reset of the synthetic tester stand; optional verified crawl overlay.
// reset.ts [--yes] [--crawl-state <state> --manifest <file>]
import { type ChildProcess } from "node:child_process";
import { chmodSync, closeSync, openSync, writeFileSync } from "node:fs";

import {
  ask,
  background,
  capture,
  check,
  exit,
  fail,
  isDirectory,
  main,
  optionValue,
  pause,
  QUIET,
  run,
  say,
  sourceEnv,
  withCleanup,
} from "../shared/proc.ts";
import { env } from "../shared/secrets.ts";
import { HERE, NS, REPO, STATE_DIR } from "./env.ts";
import { testerGuard, testerLock, testerUnlock } from "./guard.ts";

const STATES = new Set("draft submitted returned published archived closed reopened".split(" "));
const USAGE_STATUS = 2;
const PG_PORT = "55432";
const REDIS_PORT = "56379";
const BACKUP_ATTEMPTS = 120;
const BACKUP_WAIT = 5;
const FORWARD_ATTEMPTS = 30;
const PRIVATE_UMASK = 0o077;
const PRIVATE_FILE = 0o600;
const API = "deploy/api";

interface Options {
  yes: boolean;
  crawlState: string;
  manifest: string;
}

function parseFlag(options: Options, flag: string, rest: string[]): Options {
  if (flag === "--yes") return { ...options, yes: true };
  if (flag === "--crawl-state") {
    return { ...options, crawlState: optionValue(rest.shift(), "state required") };
  }
  if (flag === "--manifest") {
    return { ...options, manifest: optionValue(rest.shift(), "manifest path required") };
  }
  return fail(`Unknown reset argument: ${flag}`, USAGE_STATUS);
}

function parseArguments(args: readonly string[]): Options {
  let options: Options = { yes: false, crawlState: "", manifest: "" };
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    options = parseFlag(options, flag, rest);
  }
  return options;
}

function validate({ crawlState, manifest }: Options): void {
  if (!crawlState) {
    if (manifest) fail("--manifest needs --crawl-state", USAGE_STATUS);
    return;
  }
  if (!STATES.has(crawlState)) fail("Unknown crawl state", USAGE_STATUS);
  if (!manifest) fail("--crawl-state needs --manifest", USAGE_STATUS);
}

// What the cleanup has to undo.
const changed = {
  forwards: [] as ChildProcess[],
  replicas: "",
  stopped: false,
  backupSuspend: "",
  backupsSuspended: false,
};

const kubectl = (...args: string[]): [string, string[]] => ["kubectl", ["-n", NS, ...args]];

const suspend = (value: boolean): [string, string[]] =>
  kubectl("patch", "cronjob/backup", "--type=merge", "-p", `{"spec":{"suspend":${String(value)}}}`);

async function restoreApi(): Promise<boolean> {
  const scale = kubectl("scale", API, `--replicas=${changed.replicas}`);
  let restored = (await run(...scale, { stdout: "ignore" })) === 0;
  if (changed.replicas !== "0") {
    const rollout = kubectl("rollout", "status", API, "--timeout=300s");
    restored = (await run(...rollout)) === 0 && restored;
  }
  return restored;
}

// A CronJob that was already suspended before the reset stays suspended.
async function resumeBackups(): Promise<boolean> {
  if (!changed.backupsSuspended || changed.backupSuspend === "true") return true;
  return (await run(...suspend(false), { stdout: "ignore" })) === 0;
}

async function cleanup(status: number): Promise<number> {
  let result = status;
  for (const forward of changed.forwards) forward.kill();
  if (changed.stopped && !(await restoreApi())) result = 1;
  if (!(await resumeBackups())) result = 1;
  if (testerUnlock() !== 0) result = 1;
  return result;
}

async function read(resource: string, path: string, refusal: string) {
  const [name, args] = kubectl("get", resource, "-o", `jsonpath={${path}}`);
  const result = await capture(name, args);
  if (result.status !== 0) fail(refusal);
  return result.text;
}

async function capturePrestate(): Promise<void> {
  changed.replicas = await read(
    API,
    ".spec.replicas",
    "Could not read API replica count; refusing reset.",
  );
  if (!/^\d+$/u.test(changed.replicas)) {
    fail("Invalid API replica count; refusing reset.");
  }
  // The tester backup CronJob dumps weeklyreport_e2e; keep it off the database while it is reset.
  changed.backupSuspend = await read(
    "cronjob/backup",
    ".spec.suspend",
    "Could not read backup CronJob suspension; refusing reset.",
  );
  if (!["true", "false", ""].includes(changed.backupSuspend)) {
    fail("Invalid backup CronJob suspension; refusing reset.");
  }
}

// Suspension does not stop a running backup Job; wait up to 10 minutes for it to finish.
// Returns the backup pods that are still running after the wait.
async function awaitRunningBackups(): Promise<string> {
  const [name, args] = kubectl(
    "get",
    "pods",
    "-l",
    "app.kubernetes.io/component=backup",
    "--field-selector=status.phase!=Succeeded,status.phase!=Failed",
    "-o",
    "name",
  );
  let active = "";
  for (let attempt = 0; attempt < BACKUP_ATTEMPTS; attempt += 1) {
    const result = await capture(name, args);
    if (result.status !== 0) exit(result.status);
    active = result.text;
    if (!active) break;
    await pause(BACKUP_WAIT);
  }
  return active;
}

async function quiesceBackups(): Promise<void> {
  changed.backupsSuspended = true;
  await check(...suspend(true), { stdout: "ignore" });
  const active = await awaitRunningBackups();
  if (active) fail(`A backup is still running; refusing reset: ${active}`);
}

const forwardLog = (service: string): string => `${STATE_DIR}/pf-reset-${service}.log`;

async function ensureFree(port: string): Promise<boolean> {
  const args = [`-iTCP:${port}`, "-sTCP:LISTEN"];
  return (await run("lsof", args, QUIET)) !== 0;
}

async function prepareForwards(): Promise<void> {
  const previous = process.umask(PRIVATE_UMASK);
  const logs = [forwardLog("postgres"), forwardLog("redis")];
  for (const log of logs) writeFileSync(log, "");
  for (const log of logs) chmodSync(log, PRIVATE_FILE);
  process.umask(previous);
  for (const port of [PG_PORT, REDIS_PORT]) {
    if (!(await ensureFree(port))) fail(`Port ${port} is busy.`);
  }
}

async function prepareWorkspace(): Promise<void> {
  Object.assign(process.env, {
    DATABASE_URL: `postgresql://weeklyreport:${env("DB_PASSWORD")}@127.0.0.1:${PG_PORT}/weeklyreport_e2e`,
    E2E_AI_PROVIDER_API_KEY: "",
    PRISMA_USER_CONSENT_FOR_DANGEROUS_AI_ACTION: "e2e test database only",
    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: REDIS_PORT,
    REDIS_DB: "15",
  });
  process.chdir(REPO);
  if (!isDirectory("node_modules")) {
    await check("pnpm", ["install", "--frozen-lockfile"]);
  }
  const generate = ["--filter", "@weeklyreport/api", "db:generate"];
  await check("pnpm", generate, { stdout: "ignore" });
  say(`Target: postgresql://***@127.0.0.1:${PG_PORT}/weeklyreport_e2e; Redis DB 15`);
  await tsx(
    "-e",
    'import { assertE2eRuntimeDestructive } from "./prisma/guards/destructive-guard.ts"; assertE2eRuntimeDestructive("tester-reset")',
  );
}

async function tsx(...args: string[]): Promise<void> {
  await check("pnpm", ["exec", "tsx", ...args]);
}

// Observability hook (full-run.ts): collect api coverage, logs and database statistics before they are wiped.
async function hook(variable: string): Promise<void> {
  const command = process.env[variable];
  if (command) await check("bash", ["-c", command]);
}

function forward(service: string, ports: string): void {
  const args = ["port-forward", "--address", "127.0.0.1", `svc/${service}`];
  changed.forwards.push(background(kubectl(...args, ports), forwardLog(service)));
}

async function awaitForward(service: string, port: string): Promise<void> {
  for (let attempt = 0; attempt < FORWARD_ATTEMPTS; attempt += 1) {
    if (!(await ensureFree(port))) break;
    await pause(1);
  }
  if (await ensureFree(port)) {
    fail(`${service} port-forward did not start: ${port}; see ${forwardLog(service)}`);
  }
}

async function stopApiAndForward(): Promise<void> {
  changed.stopped = true;
  await check(...kubectl("scale", API, "--replicas=0"), {
    stdout: "ignore",
  });
  const gone = ["wait", "--for=delete", "pod", "-l", "app.kubernetes.io/component=api"];
  await check(...kubectl(...gone, "--timeout=120s"));
  forward("postgres", `${PG_PORT}:5432`);
  forward("redis", `${REDIS_PORT}:6379`);
  await awaitForward("postgres", PG_PORT);
  await awaitForward("redis", REDIS_PORT);
}

async function reseed({ crawlState, manifest }: Options): Promise<void> {
  await tsx("prisma/operations/migrate-reset.ts");
  if (crawlState) {
    const seed = "prisma/seeds/fixtures/ui-crawl-state.ts";
    await tsx(seed, crawlState, "--manifest", manifest);
  } else {
    const seed = ["../../prisma/seeds/profiles/seed-profile-validate/seed-profile.ts", "full"];
    await check("pnpm", ["exec", "tsx", ...seed], { cwd: "apps/api" });
  }
  const sql = openSync(`${HERE}/post-seed.sql`, "r");
  const psql =
    "exec -i statefulset/postgres -- psql -U weeklyreport -d weeklyreport_e2e -v ON_ERROR_STOP=1";
  await check(...kubectl(...psql.split(" ")), { stdin: sql });
  closeSync(sql);
}

async function reset(options: Options): Promise<void> {
  Object.assign(process.env, await sourceEnv(`${STATE_DIR}/secrets.env`));
  if (!process.env.DB_PASSWORD) {
    fail("Missing required secret: DB_PASSWORD");
  }
  await capturePrestate();
  await quiesceBackups();
  await prepareForwards();
  await prepareWorkspace();
  await hook("WR_PRE_RESET_HOOK");
  await stopApiAndForward();
  await reseed(options);
  await hook("WR_POST_RESET_HOOK");
  await tsx(
    "-e",
    'import { flushRedis } from "./prisma/operations/reset-hard.ts"; void flushRedis()',
  );
  say("Demo data reset.");
}

await main(async () => {
  const options = parseArguments(process.argv.slice(2));
  validate(options);
  const guard = await testerGuard();
  if (guard !== 0) exit(guard);
  if (!options.yes) {
    const answer = ask(`Wipe the database in ${NS} and reseed demo data? (yes/no): `);
    if (answer !== "yes") {
      say("Cancelled");
      return;
    }
  }
  const lock = testerLock();
  if (lock !== 0) exit(lock);
  await withCleanup(() => reset(options), cleanup);
});
