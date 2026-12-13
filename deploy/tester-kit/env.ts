// Shared settings and port-forwards, imported by start/reset/stop/setup. Not
// executed directly.
import { type ChildProcess } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  background,
  capture,
  exit,
  fail,
  isFile,
  pause,
  QUIET,
  run,
  warn,
  withCleanup,
} from "../shared/proc.ts";

const setting = (name: string, fallback: string): string =>
  process.env[name] || fallback;

export const NS = setting("NS", "wr-tester");
export const STATE_DIR = setting(
  "STATE_DIR",
  `${process.env.HOME ?? ""}/.local/state/wr-tester`,
);
export const HERE = import.meta.dirname;
export const REPO = resolve(HERE, "../..");
// Browser-facing ports. Override them (with NS and STATE_DIR) to run a second
// stand beside an existing one: start.ts feeds them into the SAML URLs.
export const APP_PORT = setting("APP_PORT", "8080");
export const KC_PORT = setting("KC_PORT", "8081");
export const MAIL_PORT = setting("MAIL_PORT", "8026");

const LOCK_ATTEMPTS = 300;
const LOCK_WAIT = 0.1;
const FREE_ATTEMPTS = 25;
const LISTEN_ATTEMPTS = 50;
const POLL_WAIT = 0.2;
const LOG_TAIL = "5";

const pidPath = (name: string): string => `${STATE_DIR}/pf-${name}.pid`;

// One tab-separated line, split the way `IFS=<tab> read` splits it: runs of
// tabs collapse, and a line without its newline is an incomplete record.
function readRecord(name: string) {
  const [line = "", ...rest] = readFileSync(pidPath(name), "utf8").split("\n");
  const [pid = "", started = "", ...target] = line.split("\t").filter(Boolean);
  return {
    complete: rest.length > 0,
    pid,
    started,
    target: target.join("\t"),
  };
}

// Any failed probe, a foreign owner included, reads as "not alive".
function isAlive(pid: string): boolean {
  if (!/^\d+$/u.test(pid) || Number(pid) <= 0) return false;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

async function inspect(format: readonly string[], pid: string) {
  const result = await capture("ps", [...format, "-p", pid], {
    stderr: "ignore",
  });
  return result.text;
}

// The pidfile still describes the live process pfStart spawned — same numeric
// PID, same start time, and the command line still carries the recorded forward
// target. A bare PID is not identity: reused, dead, old-format or partial
// records fail closed instead of being trusted.
async function pfOwned(name: string): Promise<boolean> {
  if (!isFile(pidPath(name))) return false;
  const { complete, pid, started, target } = readRecord(name);
  if (!complete || !started || !target || !isAlive(pid)) return false;
  if ((await inspect(["-o", "lstart="], pid)) !== started) return false;
  return (await inspect(["-ww", "-o", "command="], pid)).includes(target);
}

const listener = (port: string): string[] => [`-iTCP:${port}`, "-sTCP:LISTEN"];

const portBusy = async (port: string): Promise<boolean> =>
  (await run("lsof", listener(port), QUIET)) === 0;

const listens = async (pid: string, port: string): Promise<boolean> =>
  (await run("lsof", ["-a", "-p", pid, ...listener(port)], QUIET)) === 0;

/**
 * Signal only the recorded forward. A pidfile whose PID is alive but fails the
 * identity check belongs to another process — it is left alone, never
 * signalled. Returns the status of removing the pidfile.
 */
export async function pfStop(name: string): Promise<number> {
  const file = pidPath(name);
  if (!isFile(file)) return 0;
  const { pid } = readRecord(name);
  if (await pfOwned(name)) {
    try {
      process.kill(Number(pid));
    } catch {
      // It ended between the identity check and the signal.
    }
  } else if (isAlive(pid)) {
    warn(
      `pf-${name}: PID ${pid} is alive but is not the recorded port-forward; leaving it alone.`,
    );
  }
  return run("rm", ["-f", file]);
}

interface Forward {
  readonly name: string;
  readonly service: string;
  readonly localPort: string;
  readonly remotePort: string;
}

const describe = ({ service, localPort, remotePort }: Forward): string =>
  `port-forward --address 127.0.0.1 svc/${service} ${localPort}:${remotePort}`;

// Reuse only the requested forward whose own process listens now. A verified-
// owned record for another target or one that never listened is replaced
// (pfOwned already proved the PID is ours); a foreign process never gets here.
async function reused(forward: Forward): Promise<boolean> {
  const { name, localPort } = forward;
  if (!(await pfOwned(name))) return false;
  const { pid, target } = readRecord(name);
  if (target === describe(forward) && (await listens(pid, localPort))) {
    return true;
  }
  await pfStop(name);
  for (let attempt = 0; attempt < FREE_ATTEMPTS; attempt += 1) {
    if (!(await portBusy(localPort))) break;
    await pause(POLL_WAIT);
  }
  return false;
}

const gone = (child: ChildProcess): boolean =>
  child.pid === undefined ||
  child.exitCode !== null ||
  child.signalCode !== null;

async function recorded(
  forward: Forward,
  child: ChildProcess,
): Promise<boolean> {
  const pid = String(child.pid);
  for (let attempt = 0; attempt < LISTEN_ATTEMPTS; attempt += 1) {
    if (await listens(pid, forward.localPort)) {
      const started = await inspect(["-o", "lstart="], pid);
      writeFileSync(
        pidPath(forward.name),
        `${pid}\t${started}\t${describe(forward)}\n`,
      );
      return true;
    }
    if (gone(child)) break;
    await pause(POLL_WAIT);
  }
  return false;
}

async function startLocked(forward: Forward): Promise<void> {
  const { name, service, localPort } = forward;
  const log = `${STATE_DIR}/pf-${name}.log`;
  if (await reused(forward)) return;
  rmSync(pidPath(name), { force: true });
  if (await portBusy(localPort)) {
    fail(
      `Port ${localPort} is busy (another stand or program). Free it and re-run.`,
    );
  }
  // The forward outlives this script: own session, no inherited pipes.
  const kubectl = ["kubectl", "-n", NS, ...describe(forward).split(" ")];
  const child = background(["nohup", kubectl], log, true);
  if (await recorded(forward, child)) return;
  child.kill();
  warn(
    `pf-${name}: port-forward to svc/${service} did not listen on ${localPort}; see ${log}`,
  );
  await run("tail", ["-n", LOG_TAIL, log], { stdout: 2 });
  exit(1);
}

function createExclusively(path: string): boolean {
  try {
    writeFileSync(path, "", { flag: "wx" });
    return true;
  } catch {
    return false;
  }
}

async function acquire(lock: string): Promise<boolean> {
  for (let attempt = 0; attempt < LOCK_ATTEMPTS; attempt += 1) {
    if (createExclusively(lock)) return true;
    await pause(LOCK_WAIT);
  }
  return false;
}

/**
 * Background port-forward, pid kept in STATE_DIR. Returns only once the
 * recorded child itself listens on the local port. Check and start share a
 * per-name lock, created exclusively, so only one caller can start and record
 * the forward.
 */
export async function pfStart(
  name: string,
  service: string,
  localPort: string,
  remotePort: string,
): Promise<void> {
  const lock = `${STATE_DIR}/pf-${name}.lock`;
  if (!(await acquire(lock))) {
    fail(`pf-${name}: ${lock} is held; remove it if no pf_start is running.`);
  }
  await withCleanup(
    () => startLocked({ name, service, localPort, remotePort }),
    (status) => {
      rmSync(lock, { force: true });
      return Promise.resolve(status);
    },
  );
}
