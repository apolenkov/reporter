import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import { runSteps } from "./runner.ts";
import { type PushPlan, selectPushPlan, type WorkspacePackage } from "./selection.ts";
import { DB_GENERATE_STEP, FULL_CHECK_STEPS } from "./steps.ts";

interface GitResult {
  readonly ok: boolean;
  readonly stdout: string;
  readonly stderr: string;
}

interface RepoContext {
  readonly branch: string;
  readonly changedFiles: readonly string[];
  readonly existingFiles: readonly string[];
  readonly originMainAvailable: boolean;
  readonly gitError?: string;
}

interface PlanResult {
  readonly plan: PushPlan;
  readonly changedCount: number;
}

const GIT_BIN = "/usr/bin/git";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const runGit = (root: string, args: readonly string[]): GitResult => {
  const result = spawnSync(GIT_BIN, ["-C", root, ...args], { encoding: "utf8" });
  return {
    ok: result.status === 0,
    stdout: result.stdout.trim(),
    stderr: result.stderr.trim(),
  };
};

const findRoot = (): string => {
  const result = spawnSync(GIT_BIN, ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr.trim());
  return result.stdout.trim();
};

const readWorkspacePatterns = (root: string): readonly string[] => {
  const parsed: unknown = parse(readFileSync(join(root, "pnpm-workspace.yaml"), "utf8"));
  if (!isRecord(parsed) || !Array.isArray(parsed.packages)) {
    throw new Error("pnpm-workspace.yaml has no packages list");
  }
  const patterns = parsed.packages;
  if (!patterns.every((item): item is string => typeof item === "string")) {
    throw new Error("pnpm-workspace.yaml packages must be strings");
  }
  return patterns;
};

const expandPattern = (root: string, pattern: string): readonly string[] => {
  if (pattern.endsWith("/*")) {
    const parent = pattern.replace(/\/\*$/u, "");
    return readdirSync(join(root, parent), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .filter((entry) => existsSync(join(root, parent, entry.name, "package.json")))
      .map((entry) => `${parent}/${entry.name}`);
  }
  if (pattern.includes("*")) throw new Error(`unsupported workspace pattern: ${pattern}`);
  return [pattern];
};

const readPackage = (root: string, dir: string): WorkspacePackage => {
  const raw: unknown = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
  if (!isRecord(raw) || typeof raw.name !== "string") {
    throw new Error(`${dir}/package.json has no package name`);
  }
  const dependencyFields = [
    "dependencies",
    "devDependencies",
    "peerDependencies",
    "optionalDependencies",
  ] as const;
  const dependencies = new Set<string>();
  for (const field of dependencyFields) {
    const value = raw[field];
    if (isRecord(value)) {
      for (const name of Object.keys(value)) dependencies.add(name);
    }
  }
  return { name: raw.name, dir, dependencies: [...dependencies] };
};

const listPackages = (root: string): readonly WorkspacePackage[] => {
  const dirs = readWorkspacePatterns(root).flatMap((pattern) => expandPattern(root, pattern));
  return dirs
    .map((dir) => readPackage(root, dir))
    .toSorted((left, right) => left.dir.localeCompare(right.dir));
};

const parsePushRefs = (args: readonly string[]): readonly string[] => {
  const index = args.indexOf("--push-refs");
  if (index === -1) return [];
  const value = args.at(index + 1) ?? "";
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
};

const pushRefTargetsMain = (line: string): boolean =>
  line.split(/\s+/u).at(2) === "refs/heads/main";

const targetsMain = (pushRefs: readonly string[], branch: string): boolean =>
  pushRefs.length > 0 ? pushRefs.some(pushRefTargetsMain) : branch === "main";

const readRepoContext = (root: string): RepoContext => {
  const branch = runGit(root, ["rev-parse", "--abbrev-ref", "HEAD"]).stdout;
  const originMain = runGit(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    "refs/remotes/origin/main^{commit}",
  ]);
  if (!originMain.ok) {
    return { branch, changedFiles: [], existingFiles: [], originMainAvailable: false };
  }
  const diff = runGit(root, ["diff", "--name-only", "origin/main...HEAD"]);
  if (!diff.ok) {
    return {
      branch,
      changedFiles: [],
      existingFiles: [],
      originMainAvailable: true,
      gitError: diff.stderr || "git diff failed",
    };
  }
  const changedFiles = diff.stdout.split("\n").filter((line) => line.length > 0);
  const existingFiles = changedFiles.filter((path) => existsSync(join(root, path)));
  return { branch, changedFiles, existingFiles, originMainAvailable: true };
};

const preparePlan = (
  root: string,
  fullRequested: boolean,
  pushRefs: readonly string[],
): PlanResult => {
  if (fullRequested) {
    return { plan: { kind: "full", reason: "check:full requested" }, changedCount: 0 };
  }
  const context = readRepoContext(root);
  try {
    const plan = selectPushPlan({
      changedFiles: context.changedFiles,
      existingFiles: context.existingFiles,
      targetIsMain: targetsMain(pushRefs, context.branch),
      originMainAvailable: context.originMainAvailable,
      ...(context.gitError === undefined ? {} : { gitError: context.gitError }),
      packages: listPackages(root),
    });
    return { plan, changedCount: context.changedFiles.length };
  } catch (error) {
    return {
      plan: { kind: "full", reason: `fast selection failed: ${errorMessage(error)}` },
      changedCount: context.changedFiles.length,
    };
  }
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const root = findRoot();
  process.chdir(root);
  const { plan, changedCount } = preparePlan(root, args.includes("--full"), parsePushRefs(args));
  if (plan.kind === "full") {
    console.log(`check:push: running full checks (${plan.reason})`);
  } else {
    const affected = plan.affectedPackages.join(", ") || "none";
    console.log(
      `check:push: fast branch checks; changed files: ${changedCount}; affected packages: ${affected}`,
    );
  }
  const steps = plan.kind === "full" ? FULL_CHECK_STEPS : [DB_GENERATE_STEP, ...plan.steps];
  const summary = await runSteps(steps);
  console.log(
    `check:push summary: passed=${summary.passed.length} failed=${summary.failed.length} skipped=${summary.skipped.length}`,
  );
  if (summary.failed.length > 0) {
    console.error(`check:push failed steps: ${summary.failed.join(", ")}`);
    process.exitCode = 1;
  }
};

await main();
