/**
 * Blocking secret scan of the published commit tree and full Git history.
 * `--commits <range>` scans only the new commits of a branch push instead.
 * Findings are redacted, so a leaked value never reaches job logs. A control
 * run on synthetic secrets proves the scanner can fail before the repository
 * is trusted: HEAD secret, history-only secret, merge-only secret and clean
 * history.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readStableRegularFile } from "./push-checks/worktree/content.ts";

// An empty variable counts as not set.
const envOr = (name: string, fallback: string): string => {
  const value = process.env[name];
  return value === undefined || value === "" ? fallback : value;
};

// Git tracing writes into the output that the scanner reads and breaks its control runs.
for (const name of Object.keys(process.env)) {
  if (name.startsWith("GIT_TRACE")) Reflect.deleteProperty(process.env, name);
}

const BIN = envOr("GITLEAKS_BIN", "gitleaks");

const GIT = "git";
const CONFIG_NAME = ".gitleaks.toml";
const HEAD = "HEAD";
const CONTROL_FAILED = 3;
const DECIMAL_RADIX = 10;
// Built from parts so the credential shape is never stored in Git.
const CONTROL_PREFIX = ["gh", "p_"].join("");
const CONTROL_SUFFIX = "R7kP2mXq9ZtL4vBn8WcD1sYh6JfA3gUe5NoE";

/** A failed scan; the exit code travels as the cause. */
class ScanFailure extends Error {}

const scanFailure = (status: number, message: string): ScanFailure =>
  new ScanFailure(message, { cause: status });

function run(command: string, args: readonly string[], cwd?: string): number {
  const result = spawnSync(command, args, { cwd, stdio: "inherit" });
  return result.status ?? 1;
}

function succeeds(command: string, args: readonly string[], cwd?: string) {
  return spawnSync(command, args, { cwd, stdio: "ignore" }).status === 0;
}

function capture(command: string, args: readonly string[]) {
  return spawnSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function git(repo: string, ...args: string[]): string {
  const result = capture(GIT, ["-C", repo, ...args]);
  if (result.status !== 0) {
    throw scanFailure(result.status ?? 1, `secret-scan: git ${args[0] ?? ""} failed`);
  }
  return result.stdout.trim();
}

// Shared by both scans; the value of --config follows.
const SCAN_FLAGS = ["--no-banner", "-v", "--redact", "--exit-code", "1", "--config"];

// Relative target: allowlist paths are repository-relative, absolute ones never match.
const treeArgs = ["dir", ...SCAN_FLAGS, CONFIG_NAME, "."];

// Include merge resolutions against the first parent and traverse all reachable parents.
const historyArgs = (repo: string, revision: string) => [
  GIT,
  ...SCAN_FLAGS,
  join(repo, CONFIG_NAME),
  `--log-opts=--diff-merges=first-parent ${revision}`,
  repo,
];

function assertControl(want: "pass" | "fail", label: string, passed: boolean): void {
  const got = passed ? "pass" : "fail";
  if (got !== want) {
    throw scanFailure(
      CONTROL_FAILED,
      `secret-scan: control '${label}' expected ${want}, got ${got}`,
    );
  }
}

// Synthetic GitHub-token shape assembled at run time, never stored in Git.
function writeControlSecret(control: string): void {
  writeFileSync(join(control, "leak.txt"), `token=${CONTROL_PREFIX}${CONTROL_SUFFIX}\n`);
}

const scanControlTree = (control: string) => succeeds(BIN, treeArgs, control);
const scanControlHistory = (control: string) => succeeds(BIN, historyArgs(control, HEAD));
const commitControl = (control: string, message: string, ...flags: string[]) =>
  git(control, "commit", "-q", ...flags, "-m", message);

function commitCleanControl(control: string, config: string): string {
  copyFileSync(config, join(control, CONFIG_NAME));
  git(control, "init", "-q", "--initial-branch=control");
  git(control, "config", "user.email", "control@example.invalid");
  git(control, "config", "user.name", "control");
  writeFileSync(join(control, "clean.txt"), "clean\n");
  git(control, "add", "-A");
  commitControl(control, "clean");
  return git(control, "rev-parse", HEAD);
}

function proveHeadSecretFails(control: string): void {
  writeControlSecret(control);
  git(control, "add", "-A");
  commitControl(control, "control: leak in HEAD");
  assertControl("fail", "secret in HEAD tree", scanControlTree(control));
  assertControl("fail", "secret in HEAD history", scanControlHistory(control));
}

function proveRemovedSecretStaysInHistory(control: string): void {
  git(control, "rm", "-q", "leak.txt");
  commitControl(control, "control: remove leak");
  assertControl("pass", "history-only secret, tree", scanControlTree(control));
  assertControl("fail", "history-only secret, history", scanControlHistory(control));
}

function proveMergeSecretFails(control: string, cleanCommit: string): void {
  // Start from clean history so the match must come from the merge itself.
  git(control, "switch", "-qc", "merge-control", cleanCommit);
  commitControl(control, "control: clean merge parent", "--allow-empty");
  assertControl("pass", "merge parents, history", scanControlHistory(control));
  git(control, "switch", "-q", "--detach", cleanCommit);
  git(control, "merge", "-q", "--no-ff", "--no-commit", "merge-control");
  writeControlSecret(control);
  git(control, "add", "leak.txt");
  commitControl(control, "control: secret in merge resolution");
  assertControl("fail", "merge resolution, history", scanControlHistory(control));
}

function proveScannerFails(control: string, config: string): void {
  const cleanCommit = commitCleanControl(control, config);
  assertControl("pass", "clean tree", scanControlTree(control));
  assertControl("pass", "clean history", scanControlHistory(control));
  proveHeadSecretFails(control);
  proveRemovedSecretStaysInHistory(control);
  proveMergeSecretFails(control, cleanCommit);
}

// The two reviewed test fixtures are public, self-signed and synthetic. Their
// SHA-256 digests pin the entire file, not its path or the line of a match.
// The historical names are covered only by the immutable commit fingerprints.
const SYNTHETIC_SAML = {
  idp: "4403009723ad91c2a8eb3cf233e546fa145e4fb1cc2e61f2de336b6adcab5e0b",
  sp: "c7ddf8bef7070c0ed4fe2b26739030f306b5eea714ccb637d7df5d7fb3f107de",
} as const;

const fixtureFailure = (): ScanFailure =>
  scanFailure(1, "secret-scan: cannot verify the published tree fixture");

function matchesFixture(path: string, expected: string): boolean {
  try {
    const file = readStableRegularFile(path);
    return file !== undefined && createHash("sha256").update(file.bytes).digest("hex") === expected;
  } catch {
    throw fixtureFailure();
  }
}

function omitExactFixture(path: string, expected: string, control: string): void {
  if (!matchesFixture(path, expected)) return;
  // Move atomically into the private control directory, outside the scanned tree.
  // Check the moved bytes again: a replacement must fail, not be silently omitted.
  const held = join(mkdtempSync(join(control, "verified-fixture-")), "fixture");
  try {
    renameSync(path, held);
  } catch {
    throw fixtureFailure();
  }
  if (!matchesFixture(held, expected)) {
    throw fixtureFailure();
  }
}

function omitSyntheticSamlFromArchive(tree: string, control: string): void {
  const root = realpathSync(tree);
  const quarantine = realpathSync(control);
  for (const name of ["fixtures", "__fixtures__"]) {
    for (const [role, digest] of Object.entries(SYNTHETIC_SAML)) {
      omitExactFixture(
        join(root, "apps/api/src/modules/auth", name, "saml", `${role}-key.pem`),
        digest,
        quarantine,
      );
    }
  }
}

function scanTree(control: string, root: string, revision: string): void {
  // Match a clean CI checkout, excluding local dependencies and build caches.
  const tree = join(control, "published-tree");
  const archive = join(control, "published.tar");
  mkdirSync(tree);
  git(root, "archive", "--format=tar", `--output=${archive}`, revision);
  if (run("tar", ["-xf", archive, "-C", tree]) !== 0) {
    throw scanFailure(1, "secret-scan: cannot extract the published tree");
  }
  omitSyntheticSamlFromArchive(tree, control);
  if (run(BIN, treeArgs, tree) !== 0) {
    throw scanFailure(1, "secret-scan: secrets found in the published tree");
  }
}

function scan(control: string): void {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const shallow = () => git(root, "rev-parse", "--is-shallow-repository");
  // A reused runner checkout is usually shallow; history needs every commit.
  if (shallow() === "true") git(root, "fetch", "--unshallow", "--quiet");
  if (shallow() !== "false") {
    throw scanFailure(2, "secret-scan: shallow clone; cannot scan history");
  }

  proveScannerFails(control, join(root, CONFIG_NAME));

  const revision = envOr("CI_COMMIT_SHA", HEAD);
  scanTree(control, root, revision);
  if (run(BIN, historyArgs(root, revision)) !== 0) {
    throw scanFailure(1, "secret-scan: secrets found in Git history");
  }
  console.log("secret-scan: published tree and history clean; controls passed");
}

interface ScanOptions {
  readonly commits?: string;
}

function parseOptions(args: readonly string[]): ScanOptions {
  const index = args.indexOf("--commits");
  if (index === -1) {
    if (args.length > 0) throw scanFailure(2, "secret-scan: unknown arguments");
    return {};
  }
  const range = args.at(index + 1);
  if (range === undefined || range.length === 0) {
    throw scanFailure(2, "secret-scan: --commits needs a range");
  }
  return { commits: range };
}

function scanCommits(control: string, range: string): void {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const count = Number.parseInt(git(root, "rev-list", "--count", range), DECIMAL_RADIX);
  if (count === 0) {
    console.log(`secret-scan: no new commits in ${range}`);
    return;
  }
  // The pushed commits may change the scan rules themselves.
  proveScannerFails(control, join(root, CONFIG_NAME));
  if (run(BIN, historyArgs(root, range)) !== 0) {
    throw scanFailure(1, `secret-scan: secrets found in new commits (${range})`);
  }
  console.log(`secret-scan: new commits clean (${range}); controls passed`);
}

function scanRequested(commits: string | undefined): void {
  const control = mkdtempSync(join(tmpdir(), "secret-scan-"));
  try {
    if (commits === undefined) scan(control);
    else scanCommits(control, commits);
  } finally {
    rmSync(control, { recursive: true, force: true });
  }
}

try {
  const { commits } = parseOptions(process.argv.slice(2));
  scanRequested(commits);
} catch (error) {
  if (!(error instanceof ScanFailure)) throw error;
  console.error(error.message);
  process.exitCode = typeof error.cause === "number" ? error.cause : 1;
}
