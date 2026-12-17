import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";

import {
  findRoot,
  readChangedFiles,
  readFileReadingTests,
  resolveCommit,
  runGit,
} from "./git-context.ts";
import { decidePushRefs, parsePushRefs } from "./push-refs.ts";
import { runSteps } from "./runner.ts";
import { type PushPlan, selectPushPlan, type WorkspacePackage } from "./selection.ts";
import { DB_GENERATE_STEP, FULL_CHECK_STEPS } from "./steps.ts";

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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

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
  const scripts = raw.scripts;
  const hasTestScript = isRecord(scripts) && typeof scripts.test === "string";
  return {
    name: raw.name,
    dir,
    dependencies: [...dependencies],
    hasTestScript,
    fileReadingTests: hasTestScript ? readFileReadingTests(root, dir) : [],
  };
};

const listPackages = (root: string): readonly WorkspacePackage[] => {
  const dirs = readWorkspacePatterns(root).flatMap((pattern) => expandPattern(root, pattern));
  return dirs
    .map((dir) => readPackage(root, dir))
    .toSorted((left, right) => left.dir.localeCompare(right.dir));
};

const readPushRefsArg = (args: readonly string[]): string => {
  const index = args.indexOf("--push-refs");
  return index === -1 ? "" : (args.at(index + 1) ?? "");
};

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
  const diff = readChangedFiles(root, "origin/main");
  if (!diff.ok) {
    return {
      branch,
      changedFiles: [],
      existingFiles: [],
      originMainAvailable: true,
      gitError: diff.error ?? "git diff failed",
    };
  }
  const existingFiles = diff.files.filter((path) => existsSync(join(root, path)));
  return {
    branch,
    changedFiles: diff.files,
    existingFiles,
    originMainAvailable: true,
  };
};

const preparePlan = (
  root: string,
  fullRequested: boolean,
  refsProvided: boolean,
  targetIsMainFromRefs: boolean,
): PlanResult => {
  if (fullRequested) {
    return { plan: { kind: "full", reason: "check:full requested" }, changedCount: 0 };
  }
  const context = readRepoContext(root);
  try {
    const plan = selectPushPlan({
      changedFiles: context.changedFiles,
      existingFiles: context.existingFiles,
      targetIsMain: refsProvided ? targetIsMainFromRefs : context.branch === "main",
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

const rejectPush = (message: string): void => {
  console.error(`check:push: ${message}`);
  process.exitCode = 1;
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const root = findRoot();
  process.chdir(root);
  const parsedRefs = parsePushRefs(readPushRefsArg(args));
  if (parsedRefs.error !== undefined) {
    rejectPush(parsedRefs.error);
    return;
  }
  const headSha = runGit(root, ["rev-parse", "HEAD"]).stdout;
  const decision = decidePushRefs(parsedRefs.refs, headSha, (sha) => resolveCommit(root, sha));
  if (decision.kind === "reject") {
    rejectPush(decision.reason ?? "push rejected");
    return;
  }
  if (decision.kind === "deletions-only") {
    console.log("check:push: push contains only branch deletions; no checks required");
    return;
  }
  const { plan, changedCount } = preparePlan(
    root,
    args.includes("--full"),
    parsedRefs.refs.length > 0,
    decision.targetIsMain,
  );
  if (plan.kind === "full") {
    console.log(`check:push: running full checks (${plan.reason})`);
  } else {
    const direct = plan.directPackages.join(", ") || "none";
    const dependent = plan.dependentPackages.join(", ") || "none";
    console.log(
      `check:push: fast branch checks; changed files: ${changedCount}; direct packages: ${direct}; dependent packages: ${dependent}`,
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
