import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { test, vi } from "vitest";

import { DOGFOOD_STUBS } from "./tester-kit-dogfood.fixtures.ts";
import { createTestStand, named } from "./tester-kit-stand.fixtures.ts";

vi.setConfig({ testTimeout: 30_000 });

const BASE = "http://localhost:8080";
// Fake stand passwords, assembled so the file holds no secret-shaped literal.
const SECRETS = ["LEAD1", "HEAD", "VIEWER", "ADMIN"]
  .map((role) => `PW_${role}=pw-${role === "LEAD1" ? "lead" : role.toLowerCase()}\n`)
  .join("");

const setup = () => {
  const stand = createTestStand();
  const out = join(stand.root, "evidence");
  writeFileSync(join(stand.state, "secrets.env"), SECRETS);
  for (const [name, body] of Object.entries(DOGFOOD_STUBS)) {
    stand.stub(name, body);
  }
  const run = (args: string[] = [], environment: Record<string, string> = {}) =>
    stand.run("dogfood.ts", ["--out", out, ...args], environment);
  const summary = () => readFileSync(join(out, "summary.tsv"), "utf8").trimEnd().split("\n");
  return { out, run, stand, summary };
};

const PAGES = {
  lead: ["/home/lead", "/reports", "/reports/trends"],
  head: ["/head/dashboard", "/reports", "/reports/trends"],
  viewer: ["/reports/latest", "/reports", "/reports/trends"],
  admin: [
    ...["users", "groups", "products", "periods", "jobs"].map((tab) => `/admin?tab=${tab}`),
    "/pdf-exports",
  ],
};

const loginSteps = (email: string, password: string) => [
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

test("without a Jev key: four roles, every key page, no npx", () => {
  const { out, run, summary } = setup();
  const result = run();

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /TYPESAFE_API_KEY is not set: Jev is skipped/u);
  assert.deepEqual(named(result.calls, "npx"), []);
  assert.deepEqual(summary(), [
    "role\tpage\tverdict\tdetail\tjev",
    ...Object.entries(PAGES).flatMap(([role, pages]) =>
      pages.map((page) => `${role}\t${page}\tPASS\t5 snapshot lines\t-`),
    ),
  ]);
  assert.deepEqual(
    named(result.calls, "sleep").flat(),
    Object.values(PAGES).flatMap((pages) => [...pages.map(() => "1"), "15"]),
  );
  for (const role of Object.keys(PAGES)) {
    assert.equal(existsSync(join(out, role, ".cookie")), false);
  }
});

test("browser calls of the first page, in order, under the session it asked for", () => {
  const { out, run } = setup();
  const result = run(["--no-jev"]);
  const calls = named(result.calls, "agent-browser");
  const directory = join(out, "lead");

  assert.deepEqual(calls[0]?.slice(0, 5), ["session", "id", "--scope", "worktree", "--prefix"]);
  assert.match(calls[0].at(5) ?? "", /^dogfood-\d+-\d+$/u);
  assert.deepEqual(calls.slice(1, 23), [
    ...loginSteps("lead1@weeklyreport.local", "pw-lead"),
    ["eval", "location.pathname"],
    ["cookies", "get", "--json"],
    ["errors"],
    ["open", `${BASE}/home/lead`],
    ["wait", "--load", "networkidle"],
    ["screenshot", "--full", `${directory}/home_lead.png`],
    ["snapshot", "-i"],
    ["console"],
    ["errors"],
    ["eval", "location.pathname + location.search"],
    ["errors"],
    ["open", `${BASE}/reports`],
  ]);
  assert.deepEqual(
    named(result.calls, "session").flat(),
    Array.from({ length: 4 }, () => "stub-session"),
  );
  assert.ok(calls.some((call) => call.includes(`${join(out, "admin")}/admin_tab_users.png`)));
  assert.equal(readFileSync(join(directory, "home_lead.console.txt"), "utf8"), "console line\n");
});

test("an inherited browser session is kept", () => {
  const { run } = setup();
  const result = run(["--no-jev"], { AGENT_BROWSER_SESSION: "mine" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    named(result.calls, "agent-browser").some(([verb]) => verb === "session"),
    false,
  );
  assert.equal(named(result.calls, "session")[0]?.[0], "mine");
});

test("with a key Jev reads each page with a private cookie file; its failure is ignored", () => {
  const { out, run, summary } = setup();
  const result = run([], { TYPESAFE_API_KEY: "fake-key", NPX_STATUS: "3" });
  const directory = join(out, "lead");

  assert.equal(result.status, 0, result.stderr);
  assert.equal(named(result.calls, "npx").length, 15);
  assert.deepEqual(named(result.calls, "npx")[0], [
    "-y",
    "@jkudish/jev-browser@0.8.3",
    "run",
    "Read this page as a first-time lead user: scroll once to see it all. Do not click, open menus or change anything.",
    `${BASE}/home/lead`,
    ...["--no-typing", "--max-steps", "3", "--max-seconds", "90"],
    ...["--cookie-file", `weeklyreport_session=@${directory}/.cookie`],
    ...["--screenshot", `${directory}/home_lead.jev.jpg`],
  ]);
  const [mode, value] = named(result.calls, "cookie")[0] ?? [];
  assert.match(mode ?? "", /^-rw-------/u);
  assert.equal(value, "fake-session");
  assert.match(summary()[1] ?? "", /\thome_lead\.jev\.json$/u);
  assert.equal(readFileSync(join(directory, "home_lead.jev.json"), "utf8"), "report\n");
  assert.equal(readFileSync(join(directory, "home_lead.jev.err"), "utf8"), "noise\n");
});

test.each([
  [{ SNAPSHOT_LINES: "4" }, "head\t/head/dashboard\tFAIL\tempty snapshot (4 lines)\t-"],
  [
    { ERROR_PAGE: "/head/dashboard" },
    "head\t/head/dashboard\tFAIL\t5 snapshot lines; 2 page errors\t-",
  ],
  [
    { REDIRECT: "/elsewhere" },
    "head\t/head/dashboard\tPASS\t5 snapshot lines; landed on /elsewhere\t-",
  ],
])("verdict with %j", (environment, row) => {
  const { run, summary } = setup();
  const result = run(["--no-jev"], environment);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(summary().includes(row), summary().join("\n"));
});

test("a sign-in step failing before the last one causes no retry", () => {
  const { run } = setup();
  const result = run(["--no-jev"], { FAIL_ON: "wait #username", FAILS: "1" });

  assert.equal(result.status, 0, result.stderr);
  assert.equal(named(result.calls, "sleep").flat().includes("65"), false);
});

test("a failed last sign-in step is retried once after 65 seconds", () => {
  const { run } = setup();
  const result = run(["--no-jev"], {
    FAIL_ON: "wait --load networkidle",
    FAILS: "2",
  });

  // Both waits of the first attempt fail; the retry then passes.
  assert.equal(result.status, 0, result.stderr);
  assert.equal(named(result.calls, "sleep")[0]?.[0], "65");
});

test("a failed retry stops at its first failing step with that status", () => {
  const { run } = setup();
  const result = run(["--no-jev"], { FAIL_ON: "wait *", FAILS: "99" });
  const steps = loginSteps("lead1@weeklyreport.local", "pw-lead");

  assert.equal(result.status, 4);
  assert.deepEqual(named(result.calls, "agent-browser").slice(1), [...steps, ...steps.slice(0, 3)]);
});

test("a failing page command stops the pass with its status", () => {
  const { run, summary } = setup();
  const result = run(["--no-jev"], { FAIL_ON: "screenshot *", FAILS: "1" });

  assert.equal(result.status, 4);
  assert.deepEqual(summary(), ["role\tpage\tverdict\tdetail\tjev"]);
});

test.each([
  [{ COOKIES: '{"data":{"cookies":[]}}' }, /No weeklyreport_session cookie/u],
  [{ SECRETS: "PW_HEAD=x\n" }, /PW_LEAD1: unbound variable/u],
])("%j fails with status 1", (environment, message) => {
  const { run, stand } = setup();
  if ("SECRETS" in environment) {
    writeFileSync(join(stand.state, "secrets.env"), environment.SECRETS);
  }
  const result = run(["--no-jev"], "COOKIES" in environment ? environment : {});

  assert.equal(result.status, 1);
  assert.match(result.stderr, message);
});

test.each([
  [["--bogus"], 2, /Usage: .*\[--out <dir>\] \[--no-jev\]/u],
  [["--out"], 1, /--out needs a value/u],
])("arguments %j exit %s before any tool", (args, status, message) => {
  const { stand } = setup();
  const result = stand.run("dogfood.ts", args);

  assert.equal(result.status, status);
  assert.match(result.stderr, message);
  assert.deepEqual(result.calls, []);
});

test("a machine without agent-browser is refused", () => {
  const { run, stand } = setup();
  rmSync(join(stand.bin, "agent-browser"));
  const result = run();

  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing tool: agent-browser/u);
  assert.deepEqual(result.calls, []);
});

test("the evidence directory defaults to STATE_DIR", () => {
  const { stand } = setup();
  const result = stand.run("dogfood.ts", ["--no-jev"]);

  assert.equal(result.status, 0, result.stderr);
  assert.ok(readdirSync(stand.state).some((name) => /^dogfood-\d{8}-\d{6}$/u.test(name)));
});
