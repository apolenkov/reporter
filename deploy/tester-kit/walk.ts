#!/usr/bin/env node
// UI crawl of the tester stand: every role (lead, head, viewer, admin) at 1280 and 375 px.
// Presses each visible safe control, records screenshots, console, network errors, axe,
// geometry and a video per run. Dangerous actions (delete/publish/submit/archive/reopen...)
// are skipped and listed with the reason. The crawl changes data: run reset.ts afterwards.
//   walk.ts [--quick] [--reset] [--url <base-url>] [--out <dir>] [--roles lead,head] [--widths 1280,375]
//           [--max-controls <n>] [--max-pages <n>]
//   walk.ts --full [--states draft,submitted,...] [--roles ...] [--widths ...] [--max-depth <n>] [--out <dir>]
// --quick (default) presses the first level of every page in minutes. --full recurses into every
// surface it opens (dialogs, menus, tabs, disclosures) up to --max-depth (default 3), visits each
// admin tab as a page, walks every page of every role in each prepared demo state
// (draft, submitted, returned, published, archived, closed, reopened), covers filters pairwise and
// writes coverage per page and an element x state matrix. Each state is prepared by reset.ts on the
// guarded synthetic database; a final synthetic pass runs the lifecycle actions on that state's
// prepared report; the stand is reset to the demo seed at the end, also after a failure. The admin
// tabs follow the report lifecycle only in Periods and Reopen: admin walks every tab in the first state
// and just those two in the others.
// Default output: ~/.local/state/wr-tester/crawl-<time>/ (report.md, report.json, shots/, video/).
import { mkdirSync } from "node:fs";

import { timestamp } from "../shared/clock.ts";
import {
  check,
  exit,
  fail,
  hasTool,
  isDirectory,
  isFile,
  main,
  optionValue,
  run,
  say,
  warn,
  withCleanup,
} from "../shared/proc.ts";
import { APP_PORT, HERE, KC_PORT, pfStart, REPO, STATE_DIR } from "./env.ts";
import { testerGuard, testerLock, testerUnlock } from "./guard.ts";

interface Options {
  reset: boolean;
  full: boolean;
  states: string;
  roles: string;
  out: string;
  readonly extra: string[];
}

type ValueFlag = "out" | "roles" | "states";

const VALUE_FLAGS: ReadonlyMap<string, ValueFlag> = new Map([
  ["--out", "out"],
  ["--roles", "roles"],
  ["--states", "states"],
]);
const SECRETS = `${STATE_DIR}/secrets.env`;
const APP_URL = `http://localhost:${APP_PORT}`;

function parseFlag(options: Options, flag: string, rest: string[]): Options {
  const key = VALUE_FLAGS.get(flag);
  if (key) return { ...options, [key]: optionValue(rest.shift(), `${flag} needs a value`) };
  if (flag === "--reset") return { ...options, reset: true };
  if (flag === "--full") return { ...options, full: true };
  if (flag.startsWith("--out=")) {
    return {
      ...options,
      out: optionValue(flag.slice("--out=".length), "--out needs a value"),
    };
  }
  if (flag === "--quick") return options;
  return { ...options, extra: [...options.extra, flag] };
}

function parseArguments(args: readonly string[]): Options {
  let options: Options = {
    reset: false,
    full: false,
    states: "draft,submitted,returned,published,archived,closed,reopened",
    roles: "lead,head,viewer,admin",
    out: "",
    extra: [],
  };
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    options = parseFlag(options, flag, rest);
  }
  return options;
}

async function preflight(): Promise<void> {
  for (const tool of ["node", "agent-browser", "ffmpeg"]) {
    if (!hasTool(tool)) fail(`Missing tool: ${tool} (see README.md)`);
  }
  if (!isFile(SECRETS)) fail(`No ${SECRETS}. Run start.ts first.`);
  if (!isDirectory(`${REPO}/node_modules`)) {
    await check("pnpm", ["install", "--frozen-lockfile"], { cwd: REPO });
  }
  await pfStart({ name: "app", service: "edge", localPort: APP_PORT, remotePort: "8080" });
  await pfStart({ name: "keycloak", service: "keycloak", localPort: KC_PORT, remotePort: "8080" });
}

const crawler = (script: string, ...args: string[]): Promise<number> =>
  run("node", ["--experimental-strip-types", `scripts/ui-crawl/${script}.ts`, ...args]);

const crawlScript = "crawl/crawl";
const mergeScript = "full-probe/merge";

const reset = (...args: string[]): Promise<number> =>
  run("node", [`${HERE}/reset.ts`, "--yes", ...args]);

async function quickWalk(options: Options): Promise<void> {
  const out = options.out || `${STATE_DIR}/crawl-${timestamp()}`;
  let result = await crawler(
    crawlScript,
    "--quick",
    "--roles",
    options.roles,
    "--url",
    APP_URL,
    "--secrets",
    SECRETS,
    "--out",
    out,
    ...options.extra,
  );
  if (options.reset) {
    const status = await reset();
    if (status !== 0) {
      warn(`Requested reset failed with exit ${status} (crawl exit ${result})`);
      result ||= status;
    }
  }
  exit(result);
}

interface Pass {
  readonly state: string;
  readonly name: string;
  readonly manifest: string;
  readonly args: readonly string[];
}

interface FullWalk {
  readonly options: Options;
  readonly out: string;
}

async function crawl(walk: FullWalk, pass: Pass): Promise<boolean> {
  const out = `${walk.out}/state-${pass.state}/${pass.name}`;
  // The pass directory exists before the crawler can fail, so the merge reports it as missing.
  mkdirSync(out, { recursive: true });
  const status = await crawler(
    crawlScript,
    "--full",
    "--url",
    APP_URL,
    "--secrets",
    SECRETS,
    "--fixture-manifest",
    pass.manifest,
    "--out",
    out,
    ...walk.options.extra,
    ...pass.args,
  );
  return status !== 0;
}

// Admin tabs do not depend on the report lifecycle (except Periods and Reopen): every role walks every
// state, admin walks all tabs in the first state only and just those two tabs in the others.
const withoutAdmin = (roles: string): string =>
  `,${roles},`.replace(",admin,", ",").replace(/^,/u, "").replace(/,$/u, "");

const lifecycleRoles = (roles: string): string =>
  roles
    .split(",")
    .filter((role) => role === "lead" || role === "head")
    .join(",");

// A state that cannot be prepared ends the whole walk.
async function prepareState(state: string, manifest: string): Promise<void> {
  say(`== state: ${state}`);
  const prepared = await reset("--crawl-state", state, "--manifest", manifest);
  if (prepared !== 0) exit(prepared);
}

async function walkState(walk: FullWalk, state: string, first: boolean): Promise<boolean> {
  const { roles } = walk.options;
  const manifest = `${walk.out}/fixtures/${state}.json`;
  await prepareState(state, manifest);
  const pass = (name: string, ...args: string[]): Promise<boolean> =>
    crawl(walk, { state, name, manifest, args });
  const failures: boolean[] = [];
  // read pass: nothing is written; every role at every width
  const readRoles = first ? roles : withoutAdmin(roles);
  if (readRoles) failures.push(await pass("read", "--roles", readRoles));
  if (`,${roles},`.includes(",admin,") && readRoles !== roles) {
    const args = "--roles admin --admin-state-tabs --max-pages 2";
    failures.push(await pass("read-admin", ...args.split(" ")));
  }
  // synthetic pass: Lead and Head run the lifecycle actions on the prepared report, last in this state
  const synthetic = lifecycleRoles(roles);
  if (synthetic) {
    const args = ["--synthetic", "--roles", synthetic, "--widths", "1280"];
    failures.push(await pass("synthetic", ...args));
  }
  return failures.some(Boolean);
}

async function walkStates(walk: FullWalk): Promise<void> {
  process.env.CRAWL_SYNTHETIC_ORIGIN = APP_URL;
  const states = (walk.options.states.split("\n")[0] ?? "").split(",");
  if (states.at(-1) === "") states.pop();
  const failures: boolean[] = [];
  for (const [index, state] of states.entries()) {
    failures.push(await walkState(walk, state, index === 0));
  }
  if ((await crawler(mergeScript, walk.out)) !== 0) failures.push(true);
  say(`Full walk report: ${walk.out}/report.md`);
  if (failures.some(Boolean)) exit(1);
}

async function finalReset(status: number): Promise<number> {
  say("Final reset to the demo seed");
  let result = status;
  if ((await reset()) !== 0) result = 1;
  if (testerUnlock() !== 0) result = 1;
  return result;
}

async function fullWalk(options: Options): Promise<void> {
  const out = options.out || `${STATE_DIR}/crawl-full-${timestamp()}`;
  mkdirSync(out, { recursive: true });
  const guard = await testerGuard();
  if (guard !== 0) exit(guard);
  const lock = testerLock();
  if (lock !== 0) exit(lock);
  await withCleanup(() => walkStates({ options, out }), finalReset);
}

await main(async () => {
  const options = parseArguments(process.argv.slice(2));
  await preflight();
  process.chdir(REPO);
  await (options.full ? fullWalk(options) : quickWalk(options));
});
