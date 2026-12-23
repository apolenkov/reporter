#!/usr/bin/env node
// Human-like pass over the key pages of the 4 roles, with Jev as a second judge of every page.
//   dogfood.ts [--out <dir>] [--no-jev]
// Per role: SAML sign-in in a named agent-browser session, then each key page is opened, screenshotted
// and read (snapshot, console, page errors). Jev (read-only, no typing) gets the session cookie from a
// file; it is an action model without a prose verdict, so its signals (clicked, left the page, stuck,
// failing requests) are summarised by scripts/full-run/dogfood-summary.ts. A page passes only when its snapshot has
// content and the browser reported no errors; Jev signals are leads to check against the screenshot,
// never a verdict. Exploratory dogfood (agent-browser skills get dogfood) is run by the agent on top
// of this evidence and written to dogfood-notes.md in the same directory.
import {
  appendFileSync,
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import { timestamp } from "../shared/clock.ts";
import {
  capture,
  exit,
  fail,
  hasTool,
  main,
  optionValue,
  output,
  pause,
  run,
  say,
  sourceEnv,
  warn,
} from "../shared/proc.ts";
import { APP_PORT, STATE_DIR } from "./env.ts";

const USAGE_STATUS = 2;
const BROWSER = "agent-browser";
const MS_PER_SECOND = 1000;
const PRIVATE_FILE = 0o600;
const RETRY_WAIT = 65;
const ROLE_WAIT = 15;
const MIN_SNAPSHOT_LINES = 5;
const BASE = `http://localhost:${APP_PORT}`;

interface Role {
  readonly role: string;
  readonly email: string;
  readonly passwordKey: string;
  readonly pages: readonly string[];
}

interface RoleAccess {
  readonly passwordKey: string;
  /** Space-separated paths; HOME is the page the role lands on after sign-in. */
  readonly pages: string;
}

const role = (name: string, email: string, { passwordKey, pages }: RoleAccess): Role => ({
  role: name,
  email: `${email}@weeklyreport.local`,
  passwordKey,
  pages: pages.split(" "),
});

const ROLES: readonly Role[] = [
  role("lead", "lead1", { passwordKey: "PW_LEAD1", pages: "HOME /reports /reports/trends" }),
  role("head", "head", {
    passwordKey: "PW_HEAD",
    pages: "/head/dashboard /reports /reports/trends",
  }),
  role("viewer", "viewer", {
    passwordKey: "PW_VIEWER",
    pages: "/reports/latest /reports /reports/trends",
  }),
  role("admin", "admin", {
    passwordKey: "PW_ADMIN",
    pages:
      "/admin?tab=users /admin?tab=groups /admin?tab=products /admin?tab=periods /admin?tab=jobs /pdf-exports",
  }),
];

interface Options {
  out: string;
  jev: boolean;
}

function parseArguments(args: readonly string[]): Options {
  const options: Options = {
    out: `${STATE_DIR}/dogfood-${timestamp()}`,
    jev: true,
  };
  const rest = [...args];
  for (let flag = rest.shift(); flag !== undefined; flag = rest.shift()) {
    if (flag === "--out") {
      options.out = optionValue(rest.shift(), "--out needs a value");
    } else if (flag === "--no-jev") options.jev = false;
    else {
      const usage = `Usage: ${process.argv[1] ?? ""} [--out <dir>] [--no-jev]`;
      fail(usage, USAGE_STATUS);
    }
  }
  return options;
}

type Step = readonly string[];

const browser = (...args: string[]): Promise<number> => run(BROWSER, args, { stdout: "ignore" });

const evaluate = async (expression: string): Promise<string> => {
  const text = await output(BROWSER, ["eval", expression]);
  return text.replaceAll('"', "");
};

async function mustPass(status: Promise<number>): Promise<void> {
  const code = await status;
  if (code !== 0) exit(code);
}

function loginSteps(email: string, password: string): Step[] {
  return [
    ["cookies", "clear"],
    ["open", BASE],
    ["wait", "--load", "networkidle"],
    [
      "eval",
      "[...document.querySelectorAll('a')].find((a) => /sign in/i.test(a.textContent))?.click()",
    ],
    ["wait", "#username"],
    ["fill", "#username", email],
    ["fill", "#password", password],
    ["click", "#kc-login"],
    ["wait", "--url", `${BASE}/**`],
    ["wait", "--load", "networkidle"],
  ];
}

// One retry: the stand allows 5 sign-ins a minute per address. The first
// attempt runs every step and reports the last one; the retry stops at the
// first failure.
async function signIn(email: string, password: string): Promise<void> {
  const steps = loginSteps(email, password);
  let status = 0;
  for (const step of steps) status = await browser(...step);
  if (status === 0) return;
  await pause(RETRY_WAIT);
  for (const step of steps) await mustPass(browser(...step));
}

async function saveCookie(file: string): Promise<void> {
  writeFileSync(file, "", { mode: PRIVATE_FILE });
  const json = await output(BROWSER, ["cookies", "get", "--json"]);
  const parsed = JSON.parse(json) as {
    data: { cookies: { name: string; value: string }[] };
  };
  const session = parsed.data.cookies.find((cookie) => cookie.name === "weeklyreport_session");
  if (!session) fail("No weeklyreport_session cookie");
  writeFileSync(file, session.value);
}

async function record(file: string, command: string, withErrors = true): Promise<number> {
  const descriptor = openSync(file, "w");
  const status = await run(BROWSER, command.split(" "), {
    stdout: descriptor,
    stderr: withErrors ? descriptor : "inherit",
  });
  closeSync(descriptor);
  return status;
}

interface Visit {
  readonly role: string;
  readonly page: string;
  readonly directory: string;
  readonly slug: string;
}

interface Verdict {
  readonly verdict: string;
  readonly detail: string;
}

async function judge({ page, directory, slug }: Visit): Promise<Verdict> {
  const final = await evaluate("location.pathname + location.search");
  const base = `${directory}/${slug}`;
  const snapshot = readFileSync(`${base}.snapshot.txt`, "utf8");
  const lines = snapshot.split("\n").length - 1;
  const errors = readFileSync(`${base}.errors.txt`, "utf8").split("\n").filter(Boolean).length;
  let verdict = "PASS";
  let detail = `${lines} snapshot lines`;
  if (lines < MIN_SNAPSHOT_LINES) {
    verdict = "FAIL";
    detail = `empty snapshot (${lines} lines)`;
  }
  if (errors !== 0) {
    verdict = "FAIL";
    detail = `${detail}; ${errors} page errors`;
  }
  if (final !== page) detail = `${detail}; landed on ${final}`;
  return { verdict, detail };
}

async function jevPass(visit: Visit, cookie: string): Promise<string> {
  const { role: name, page, directory, slug } = visit;
  const base = `${directory}/${slug}`;
  const report = openSync(`${base}.jev.json`, "w");
  const errors = openSync(`${base}.jev.err`, "w");
  const args = [
    ...["-y", "@jkudish/jev-browser@0.8.3", "run"],
    `Read this page as a first-time ${name} user: scroll once to see it all. Do not click, open menus or change anything.`,
    `${BASE}${page}`,
    ...["--no-typing", "--max-steps", "3", "--max-seconds", "90"],
    ...["--cookie-file", `weeklyreport_session=@${cookie}`],
    ...["--screenshot", `${base}.jev.jpg`],
  ];
  await run("npx", args, { stdout: report, stderr: errors });
  closeSync(report);
  closeSync(errors);
  return `${slug}.jev.json`;
}

async function capturePage({ page, directory, slug }: Visit): Promise<void> {
  const base = `${directory}/${slug}`;
  // drain earlier errors
  await run(BROWSER, ["errors"], {
    stdout: "ignore",
    stderr: "ignore",
  });
  await mustPass(browser("open", `${BASE}${page}`));
  await mustPass(browser("wait", "--load", "networkidle"));
  await pause(1);
  await mustPass(browser("screenshot", "--full", `${base}.png`));
  await mustPass(record(`${base}.snapshot.txt`, "snapshot -i", false));
  await record(`${base}.console.txt`, "console");
  await record(`${base}.errors.txt`, "errors");
}

async function passRole(options: Options, entry: Role, password: string): Promise<void> {
  const directory = `${options.out}/${entry.role}`;
  mkdirSync(directory, { recursive: true });
  await signIn(entry.email, password);
  const home = await evaluate("location.pathname");
  const cookie = `${directory}/.cookie`;
  await saveCookie(cookie);
  for (const listed of entry.pages) {
    const page = listed === "HOME" ? home : listed;
    const slug = page.replaceAll(/[^A-Za-z0-9\n]/gu, "_").replace(/^_*/u, "");
    const visit = { role: entry.role, page, directory, slug };
    await capturePage(visit);
    const { verdict, detail } = await judge(visit);
    const note = options.jev ? await jevPass(visit, cookie) : "-";
    appendFileSync(
      `${options.out}/summary.tsv`,
      `${entry.role}\t${page}\t${verdict}\t${detail}\t${note}\n`,
    );
    say(`${entry.role} ${page} ${verdict} (${detail})`);
  }
  rmSync(cookie, { force: true });
  await pause(ROLE_WAIT);
}

async function ensureSession(): Promise<void> {
  if (process.env.AGENT_BROWSER_SESSION) return;
  const prefix = `dogfood-${Math.floor(Date.now() / MS_PER_SECOND)}-${process.pid}`;
  const args = ["session", "id", "--scope", "worktree", "--prefix", prefix];
  const session = await capture(BROWSER, args);
  process.env.AGENT_BROWSER_SESSION = session.text;
}

await main(async () => {
  const options = parseArguments(process.argv.slice(2));
  if (!hasTool(BROWSER)) {
    fail("Missing tool: agent-browser (see README.md)");
  }
  if (options.jev && !process.env.TYPESAFE_API_KEY) {
    warn("TYPESAFE_API_KEY is not set: Jev is skipped");
    options.jev = false;
  }
  const secrets = await sourceEnv(`${STATE_DIR}/secrets.env`);
  mkdirSync(options.out, { recursive: true });
  await ensureSession();
  writeFileSync(`${options.out}/summary.tsv`, "role\tpage\tverdict\tdetail\tjev\n");
  for (const entry of ROLES) {
    const password = secrets[entry.passwordKey] ?? fail(`${entry.passwordKey}: unbound variable`);
    await passRole(options, entry, password);
  }
  say(`Dogfood evidence: ${options.out} (summary.tsv)`);
});
