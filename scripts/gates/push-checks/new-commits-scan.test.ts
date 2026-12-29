import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, test } from "vitest";

const GIT_BIN = "/usr/bin/git";
const SCANNER = resolve("scripts/gates/secret-scan.ts");
const CONFIG = ".gitleaks.toml";
const CONTROL_FAILED = 3;
const SCAN_TIMEOUT_MS = 30_000;
// Built from parts so the credential shape is never stored in Git.
const PLANTED = `token=${["gh", "p_"].join("")}R7kP2mXq9ZtL4vBn8WcD1sYh6JfA3gUe5NoE\n`;
const ALLOW_EVERYTHING = '[extend]\nuseDefault = true\n[[allowlists]]\nregexes = [".*"]\n';

const roots: string[] = [];

// Never falls back to a directory: git would then write into the real repository.
const fixtureRoot = (): string => {
  const root = roots.at(-1);
  if (root === undefined) throw new Error("no fixture repository");
  return root;
};

const git = (...args: readonly string[]): void => {
  const result = spawnSync(GIT_BIN, args, { cwd: fixtureRoot(), encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
};

const commitFile = (name: string, content: string): void => {
  const file = join(fixtureRoot(), name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  git("add", "-A");
  git("commit", "-q", "-m", `chore: write ${name}`);
};

const scanNewCommits = (extra: Readonly<Record<string, string>> = {}): number | null =>
  spawnSync(process.execPath, [SCANNER, "--commits", "base..HEAD"], {
    cwd: fixtureRoot(),
    env: { ...process.env, ...extra },
  }).status;

describe("the secret scan of new commits", () => {
  beforeEach(() => {
    roots.push(mkdtempSync(join(tmpdir(), "new-commits-scan-")));
    git("init", "-q", "-b", "main");
    git("config", "user.email", "fixture@example.invalid");
    git("config", "user.name", "fixture");
    copyFileSync(resolve(CONFIG), join(fixtureRoot(), CONFIG));
    commitFile("readme.txt", "base\n");
    git("tag", "base");
  });

  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
  });

  test("passes clean commits", { timeout: SCAN_TIMEOUT_MS }, () => {
    commitFile("clean.txt", "clean\n");
    expect(scanNewCommits()).toBe(0);
  });

  test("is not broken by Git tracing", { timeout: SCAN_TIMEOUT_MS }, () => {
    commitFile("clean.txt", "clean\n");
    expect(scanNewCommits({ GIT_TRACE: "1", GIT_TRACE2: "1" })).toBe(0);
    commitFile("leak.txt", PLANTED);
    expect(scanNewCommits({ GIT_TRACE: "1" })).toBe(1);
  });

  test("stops a commit with a secret", { timeout: SCAN_TIMEOUT_MS }, () => {
    commitFile("leak.txt", PLANTED);
    expect(scanNewCommits()).toBe(1);
  });

  test.each([
    "apps/api/src/modules/auth/fixtures/saml/idp-key.pem",
    "apps/api/src/modules/auth/fixtures/saml/sp-key.pem",
    "apps/api/src/modules/auth/__fixtures__/saml/idp-key.pem",
    "apps/api/src/modules/auth/__fixtures__/saml/sp-key.pem",
  ])(
    "rejects different content at a previously allowlisted fixture path: %s",
    { timeout: SCAN_TIMEOUT_MS },
    (name) => {
      commitFile(name, PLANTED);
      expect(scanNewCommits()).toBe(1);
    },
  );

  test(
    "the archived tree does not omit changed synthetic-key fixture bytes",
    { timeout: SCAN_TIMEOUT_MS },
    () => {
      commitFile("apps/api/src/modules/auth/fixtures/saml/idp-key.pem", PLANTED);
      const result = spawnSync(process.execPath, [SCANNER], {
        cwd: fixtureRoot(),
        env: { ...process.env, CI_COMMIT_SHA: "HEAD" },
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("secrets found in the published tree");
    },
  );

  test.each([
    ["exact", "secrets found in Git history"],
    ["other path", "secrets found in the published tree"],
    ["archive conversion", "secrets found in the published tree"],
  ] as const)(
    "the fixture exception covers only the exact archived bytes at the exact path: %s",
    { timeout: SCAN_TIMEOUT_MS },
    (scenario, message) => {
      const name = "apps/api/src/modules/auth/fixtures/saml/idp-key.pem";
      const target = join(fixtureRoot(), name);
      mkdirSync(dirname(target), { recursive: true });
      // The repository fixture is reviewed, public and synthetic.
      copyFileSync(resolve(name), target);
      if (scenario === "other path") {
        const other = join(fixtureRoot(), "other", name);
        mkdirSync(dirname(other), { recursive: true });
        copyFileSync(target, other);
      }
      if (scenario === "archive conversion") {
        writeFileSync(join(fixtureRoot(), ".gitattributes"), "*.pem text eol=crlf\n");
      }
      git("add", "-A");
      git("commit", "-q", "-m", "test: archived fixture");
      const result = spawnSync(process.execPath, [SCANNER], {
        cwd: fixtureRoot(),
        env: { ...process.env, CI_COMMIT_SHA: "HEAD" },
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(message);
    },
  );

  test(
    "a fixture replaced just before the quarantine move cannot pass the tree check",
    { timeout: SCAN_TIMEOUT_MS },
    () => {
      const name = "apps/api/src/modules/auth/fixtures/saml/idp-key.pem";
      const target = join(fixtureRoot(), name);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(resolve(name), target);
      git("add", "-A");
      git("commit", "-q", "-m", "test: exact fixture");
      const preload = join(fixtureRoot(), "replace-fixture.mjs");
      // Simulate a replacement at the exact operation, without a sleep or a real secret.
      writeFileSync(
        preload,
        `
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
const rename = fs.renameSync;
fs.renameSync = (source, destination) => {
  if (typeof source === "string" && source.endsWith("/published-tree/" + ${JSON.stringify(name)})) {
    fs.writeFileSync(source, process.env.SYNTHETIC_TEST_DATA);
  }
  return rename(source, destination);
};
syncBuiltinESMExports();
`,
      );
      const result = spawnSync(process.execPath, ["--import", preload, SCANNER], {
        cwd: fixtureRoot(),
        env: { ...process.env, CI_COMMIT_SHA: "HEAD", SYNTHETIC_TEST_DATA: PLANTED },
        encoding: "utf8",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("secret-scan: cannot verify the published tree fixture");
    },
  );

  test("stops when the same push switches the rules off", { timeout: SCAN_TIMEOUT_MS }, () => {
    commitFile(CONFIG, ALLOW_EVERYTHING);
    commitFile("leak.txt", PLANTED);
    expect(scanNewCommits()).toBe(CONTROL_FAILED);
  });
});
