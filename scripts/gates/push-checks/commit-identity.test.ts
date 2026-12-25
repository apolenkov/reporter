import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

const GIT_BIN = "/usr/bin/git";
const SCRIPT = resolve("scripts/gates/push-checks/commit-identity.ts");
const OWNER = "1+someone@users.noreply.github.com";
const PERSONAL = "someone@example.invalid";
const TIMEOUT_MS = 30_000;

const roots: string[] = [];

// Never falls back to a directory: git would then write into the real repository.
const fixtureRoot = (): string => {
  const root = roots.at(-1);
  if (root === undefined) throw new Error("no fixture repository");
  return root;
};

// No inherited Git variables and no global hooks: the fixture must stay away from real repositories.
const environment = (extra: Readonly<Record<string, string>> = {}): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_"))),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "fixture",
  GIT_AUTHOR_EMAIL: OWNER,
  GIT_COMMITTER_NAME: "fixture",
  GIT_COMMITTER_EMAIL: OWNER,
  ...extra,
});

const git = (args: readonly string[], extra: Readonly<Record<string, string>> = {}): void => {
  const result = spawnSync(GIT_BIN, args, {
    cwd: fixtureRoot(),
    encoding: "utf8",
    env: environment(extra),
  });
  if (result.status !== 0) throw new Error(result.stderr);
};

const commit = (message: string, extra: Readonly<Record<string, string>> = {}): void => {
  git(["commit", "-q", "--allow-empty", "-m", message], extra);
};

const check = (...args: readonly string[]) =>
  spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: fixtureRoot(),
    encoding: "utf8",
    env: environment(),
  });

const checkMessage = (message: string) => {
  const file = join(fixtureRoot(), "COMMIT_EDITMSG");
  writeFileSync(file, message);
  return check("--message", file);
};

const withCoAuthor = (address: string): string =>
  `chore: change\n\nBody.\n\nCo-Authored-By: Agent <${address}>\n`;

const STRANGER = "Co-Authored-By: Agent <noreply@deepseek.com>";
const HIDDEN = [
  ["above another paragraph", `chore: change\n\n${STRANGER}\n\nA note.\n`],
  [
    "above a listed trailer block",
    `chore: change\n\n${STRANGER}\n\n${withCoAuthor("noreply@openai.com")}`,
  ],
  ["glued to the body", `chore: change\n\nBody.\n${STRANGER}\n`],
  ["with a second address", withCoAuthor("noreply@deepseek.com> <noreply@anthropic.com")],
] as const;

beforeEach(() => {
  roots.push(mkdtempSync(join(tmpdir(), "commit-identity-")));
  git(["init", "-q", "-b", "main"]);
  commit("chore: base", { GIT_AUTHOR_EMAIL: PERSONAL });
  git(["tag", "base"]);
});

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe("the identity of new commits", { timeout: TIMEOUT_MS }, () => {
  test("passes noreply addresses and the listed agents, and ignores older commits", () => {
    commit(withCoAuthor("noreply@anthropic.com"));
    commit(withCoAuthor("noreply@openai.com"));
    commit(withCoAuthor(OWNER));
    commit("chore: merged on GitHub", { GIT_COMMITTER_EMAIL: "noreply@github.com" });
    expect(check("--commits", "base..HEAD").status).toBe(0);
  });

  test.each([
    ["author", "GIT_AUTHOR_EMAIL"],
    ["committer", "GIT_COMMITTER_EMAIL"],
  ])("stops a personal %s address", (field, variable) => {
    commit("chore: change", { [variable]: PERSONAL });
    const result = check("--commits", "base..HEAD");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${field} "${PERSONAL}"`);
  });

  test("stops an unlisted co-author below a newer clean commit", () => {
    commit(withCoAuthor("noreply@deepseek.com"));
    commit("chore: clean");
    const result = check("--commits", "base..HEAD");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('co-author "noreply@deepseek.com"');
  });

  // Table-driven case: the callback arguments follow the case-tuple positions.
  test.each(HIDDEN)("stops an unlisted co-author %s", (_label, message) => {
    commit(message);
    expect(check("--commits", "base..HEAD").status).toBe(1);
    expect(checkMessage(message).status).toBe(1);
  });

  test("without a comparison branch checks what no remote has", () => {
    expect(check("--unpublished").status).toBe(1);
    git(["update-ref", "refs/remotes/origin/topic", "HEAD"]);
    commit("chore: change");
    expect(check("--unpublished").status).toBe(0);
  });

  test.each([
    ["an unknown range", ["--commits", "missing..HEAD"]],
    ["no arguments", []],
    ["an empty range", ["--commits", ""]],
    ["a missing message file", ["--message", "missing"]],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("fails closed on %s", (_label, args) => {
    expect(check(...args).status).toBe(2);
  });
});

describe("the co-authors of a commit message", { timeout: TIMEOUT_MS }, () => {
  test("passes a listed agent and a message without co-authors", () => {
    expect(checkMessage(withCoAuthor("noreply@anthropic.com")).status).toBe(0);
    expect(checkMessage("chore: change\n").status).toBe(0);
  });

  test("stops an unlisted co-author, with Git comments below", () => {
    const result = checkMessage(`${withCoAuthor("noreply@deepseek.com")}\n# Please enter\n`);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("noreply@deepseek.com");
  });

  test("ignores comments and the diff of a verbose commit", () => {
    const line = "Co-Authored-By: Agent <noreply@deepseek.com>";
    const scissors = "# ------------------------ >8 ------------------------";
    expect(checkMessage(`chore: change\n\n# ${line}\n${scissors}\n\n${line}\n`).status).toBe(0);
  });
});
