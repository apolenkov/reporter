/**
 * Blocking secret scan of the published commit tree and full Git history.
 * `--commits <range>` scans only the new commits of a branch push instead.
 * Findings are redacted, so a leaked value never reaches job logs. A control
 * run on synthetic secrets proves the scanner can fail before the repository
 * is trusted: HEAD secret, history-only secret, merge-only secret and clean
 * history.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BIN = process.env.GITLEAKS_BIN || "gitleaks";

const GIT = "git";
const CONFIG_NAME = ".gitleaks.toml";
const HEAD = "HEAD";
const CONTROL_FAILED = 3;
const DECIMAL_RADIX = 10;
// Built from parts so the credential shape is never stored in Git.
const CONTROL_PREFIX = ["gh", "p_"].join("");
const CONTROL_SUFFIX = "R7kP2mXq9ZtL4vBn8WcD1sYh6JfA3gUe5NoE";

class ScanFailure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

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
    throw new ScanFailure(result.status ?? 1, `secret-scan: git ${args[0] ?? ""} failed`);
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
    throw new ScanFailure(
      CONTROL_FAILED,
      `secret-scan: control '${label}' expected ${want}, got ${got}`,
    );
  }
}

// Synthetic GitHub-token shape assembled at run time, never stored in Git.
function writeControlSecret(control: string): void {
  writeFileSync(join(control, "leak.txt"), `token=${CONTROL_PREFIX}${CONTROL_SUFFIX}\n`);
}

function proveScannerFails(control: string, config: string): void {
  const tree = () => succeeds(BIN, treeArgs, control);
  const history = () => succeeds(BIN, historyArgs(control, HEAD));
  const commit = (message: string, ...flags: string[]) =>
    git(control, "commit", "-q", ...flags, "-m", message);

  copyFileSync(config, join(control, CONFIG_NAME));
  git(control, "init", "-q", "--initial-branch=control");
  git(control, "config", "user.email", "control@example.invalid");
  git(control, "config", "user.name", "control");
  writeFileSync(join(control, "clean.txt"), "clean\n");
  git(control, "add", "-A");
  commit("clean");
  const cleanCommit = git(control, "rev-parse", HEAD);
  assertControl("pass", "clean tree", tree());
  assertControl("pass", "clean history", history());

  writeControlSecret(control);
  git(control, "add", "-A");
  commit("control: leak in HEAD");
  assertControl("fail", "secret in HEAD tree", tree());
  assertControl("fail", "secret in HEAD history", history());

  git(control, "rm", "-q", "leak.txt");
  commit("control: remove leak");
  assertControl("pass", "history-only secret, tree", tree());
  assertControl("fail", "history-only secret, history", history());

  // Start from clean history so the match must come from the merge itself.
  git(control, "switch", "-qc", "merge-control", cleanCommit);
  commit("control: clean merge parent", "--allow-empty");
  assertControl("pass", "merge parents, history", history());
  git(control, "switch", "-q", "--detach", cleanCommit);
  git(control, "merge", "-q", "--no-ff", "--no-commit", "merge-control");
  writeControlSecret(control);
  git(control, "add", "leak.txt");
  commit("control: secret in merge resolution");
  assertControl("fail", "merge resolution, history", history());
}

function scan(control: string): void {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const shallow = () => git(root, "rev-parse", "--is-shallow-repository");
  // A reused runner checkout is usually shallow; history needs every commit.
  if (shallow() === "true") git(root, "fetch", "--unshallow", "--quiet");
  if (shallow() !== "false") {
    throw new ScanFailure(2, "secret-scan: shallow clone; cannot scan history");
  }

  proveScannerFails(control, join(root, CONFIG_NAME));

  // Match a clean CI checkout, excluding local dependencies and build caches.
  const tree = join(control, "published-tree");
  const archive = join(control, "published.tar");
  const revision = process.env.CI_COMMIT_SHA || HEAD;
  mkdirSync(tree);
  git(root, "archive", "--format=tar", `--output=${archive}`, revision);
  if (run("tar", ["-xf", archive, "-C", tree]) !== 0) {
    throw new ScanFailure(1, "secret-scan: cannot extract the published tree");
  }
  if (run(BIN, treeArgs, tree) !== 0) {
    throw new ScanFailure(1, "secret-scan: secrets found in the published tree");
  }
  if (run(BIN, historyArgs(root, revision)) !== 0) {
    throw new ScanFailure(1, "secret-scan: secrets found in Git history");
  }
  console.log("secret-scan: published tree and history clean; controls passed");
}

interface ScanOptions {
  readonly commits?: string;
}

function parseOptions(args: readonly string[]): ScanOptions {
  const index = args.indexOf("--commits");
  if (index === -1) {
    if (args.length > 0) throw new ScanFailure(2, "secret-scan: unknown arguments");
    return {};
  }
  const range = args.at(index + 1);
  if (range === undefined || range.length === 0) {
    throw new ScanFailure(2, "secret-scan: --commits needs a range");
  }
  return { commits: range };
}

function scanCommits(range: string): void {
  const root = git(process.cwd(), "rev-parse", "--show-toplevel");
  const count = Number.parseInt(git(root, "rev-list", "--count", range), DECIMAL_RADIX);
  if (count === 0) {
    console.log(`secret-scan: no new commits in ${range}`);
    return;
  }
  if (run(BIN, historyArgs(root, range)) !== 0) {
    throw new ScanFailure(1, `secret-scan: secrets found in new commits (${range})`);
  }
  console.log(`secret-scan: new commits clean (${range})`);
}

try {
  const options = parseOptions(process.argv.slice(2));
  if (options.commits !== undefined) {
    scanCommits(options.commits);
  } else {
    const control = mkdtempSync(join(tmpdir(), "secret-scan-"));
    try {
      scan(control);
    } finally {
      rmSync(control, { recursive: true, force: true });
    }
  }
} catch (error) {
  if (!(error instanceof ScanFailure)) throw error;
  console.error(error.message);
  process.exitCode = error.status;
}
