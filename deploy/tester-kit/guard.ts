// Shared local target admission; stop must also work without a live API pod.
import {
  mkdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import { capture, fail, isFile, run, warn } from "../shared/proc.ts";
import { NS, STATE_DIR } from "./env.ts";

const state = { context: "", ownsLock: false };
const LOCK = `${STATE_DIR}/mutation.lock`;
const OWNER = "WR_TESTER_LOCK_OWNER";

export async function testerTargetGuard(): Promise<number> {
  const current = await capture("kubectl", ["config", "current-context"]);
  if (current.status !== 0) return current.status;
  const context = current.text;
  if (context !== "orbstack" && context !== "docker-desktop") {
    warn(`Refusing non-local context: ${context}`);
    return 1;
  }
  if (NS !== "wr-tester" && !NS.startsWith("wr-tester-")) {
    warn("Synthetic writes require a wr-tester* namespace");
    return 1;
  }
  state.context = context;
  return 0;
}

export function testerKubectlArgs(args: readonly string[]): string[] {
  if (!state.context) fail("TESTER_CONTEXT: Run tester_target_guard first");
  return [`--context=${state.context}`, ...args];
}

const RUNTIME_PROBE = `
    const u = new URL(process.env.DATABASE_URL);
    if (u.pathname !== "/weeklyreport_e2e" || !["pgbouncer", "postgres"].includes(u.hostname)) throw Error("Unknown tester database");
    if (process.env.REDIS_DB !== "15") throw Error("Tester stand must use Redis DB 15; redeploy current values-tester.yaml");
    if (process.env.SMTP_HOST !== "mailpit") throw Error("Tester SMTP must use Mailpit");
    if (process.env.REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED !== "false") throw Error("Outbound assistant must be disabled");
    console.log("Verified tester runtime: weeklyreport_e2e, Redis DB 15, Mailpit, outbound assistant disabled");
  `;

/** Additional runtime preflight for synthetic writes. */
export async function testerGuard(): Promise<number> {
  const target = await testerTargetGuard();
  if (target !== 0) return target;
  const args = ["-n", NS, "exec", "deploy/api", "--", "node", "-e"];
  return run("kubectl", testerKubectlArgs([...args, RUNTIME_PROBE]));
}

function inheritedLockIsValid(owner: string): boolean {
  const file = `${LOCK}/owner`;
  if (!isFile(file) || readFileSync(file, "utf8").trimEnd() !== owner) {
    return false;
  }
  if (!/^\d+$/u.test(owner)) return false;
  try {
    process.kill(Number(owner), 0);
    return true;
  } catch {
    return false;
  }
}

export function testerLock(): number {
  const inherited = process.env[OWNER];
  if (inherited) {
    if (inheritedLockIsValid(inherited)) return 0;
    warn("Invalid inherited tester lock");
    return 1;
  }
  try {
    mkdirSync(LOCK);
  } catch {
    warn(`Tester stand is busy: ${LOCK}`);
    return 1;
  }
  writeFileSync(`${LOCK}/owner`, `${process.pid}\n`);
  process.env[OWNER] = String(process.pid);
  state.ownsLock = true;
  return 0;
}

export function testerUnlock(): number {
  if (!state.ownsLock) return 0;
  try {
    rmSync(`${LOCK}/owner`, { force: true });
    rmdirSync(LOCK);
    return 0;
  } catch (error) {
    warn(error instanceof Error ? error.message : String(error));
    return 1;
  }
}
