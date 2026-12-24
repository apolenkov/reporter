import { findRoot, presentFiles, readChangedFiles, resolveCommit, runGit } from "./git-context.ts";
import { decidePushRefs, parsePushRefs } from "./push-refs.ts";
import { mergeParts, runParts } from "./runner.ts";
import { type PushPlan, selectPushPlan } from "./selection.ts";
import { CHECK_PARTS, type CheckPart, FULL_CHECK_STEPS, stepsOfPart } from "./steps.ts";

interface RepoContext {
  readonly changedFiles: readonly string[];
  readonly originMainAvailable: boolean;
  readonly gitError?: string;
}

interface PlanResult {
  readonly plan: PushPlan;
  readonly changedCount: number;
}

const readPushRefsArg = (args: readonly string[]): string => {
  const index = args.indexOf("--push-refs");
  return index === -1 ? "" : (args.at(index + 1) ?? "");
};

/** Reads `--part <name>` or `--part=<name>`; undefined when the flag is absent. */
const readPartArg = (args: readonly string[]): string | undefined => {
  const inline = args.find((arg) => arg.startsWith("--part="));
  if (inline !== undefined) return inline.slice("--part=".length);
  const index = args.indexOf("--part");
  if (index === -1) return undefined;
  return args.at(index + 1) ?? "";
};

interface PartRequest {
  readonly part?: CheckPart;
  readonly error?: string;
}

const readPartRequest = (args: readonly string[]): PartRequest => {
  const raw = readPartArg(args);
  if (raw === undefined) return {};
  if (raw.length === 0) return { error: "--part needs a part name" };
  const part = CHECK_PARTS.find((candidate) => candidate === raw);
  if (part === undefined) {
    return { error: `unknown part "${raw}"; the parts are: ${CHECK_PARTS.join(", ")}` };
  }
  if (!args.includes("--full")) {
    return { error: "a part selects a slice of the full set; run pnpm check:full --part <name>" };
  }
  return { part };
};

const readRepoContext = (root: string): RepoContext => {
  const originMain = runGit(root, [
    "rev-parse",
    "--verify",
    "--quiet",
    "refs/remotes/origin/main^{commit}",
  ]);
  if (!originMain.ok) {
    return { changedFiles: [], originMainAvailable: false };
  }
  const diff = readChangedFiles(root, "origin/main");
  if (!diff.ok) {
    return {
      changedFiles: [],
      originMainAvailable: true,
      gitError: diff.error ?? "git diff failed",
    };
  }
  return { changedFiles: diff.files, originMainAvailable: true };
};

const fullPlanResult = (part: CheckPart | undefined): PlanResult => ({
  plan: {
    kind: "full",
    reason: part === undefined ? "check:full requested" : `part ${part} of check:full`,
    steps: part === undefined ? FULL_CHECK_STEPS : stepsOfPart(part),
  },
  changedCount: 0,
});

const pushPlanResult = (root: string): PlanResult => {
  const context = readRepoContext(root);
  const changedFiles = presentFiles(root, context.changedFiles);
  const plan = selectPushPlan({ ...context, changedFiles });
  return { plan, changedCount: changedFiles.length };
};

const preparePlan = (
  root: string,
  fullRequested: boolean,
  part: CheckPart | undefined,
): PlanResult => (fullRequested ? fullPlanResult(part) : pushPlanResult(root));

const rejectPush = (message: string): void => {
  console.error(`check:push: ${message}`);
  process.exitCode = 1;
};

/** Reports whether the pushed refs call for checks; a rejected push is reported here. */
const pushNeedsChecks = (root: string, args: readonly string[]): boolean => {
  const parsedRefs = parsePushRefs(readPushRefsArg(args));
  if (parsedRefs.error !== undefined) {
    rejectPush(parsedRefs.error);
    return false;
  }
  const headSha = runGit(root, ["rev-parse", "HEAD"]).stdout;
  const decision = decidePushRefs(parsedRefs.refs, headSha, (sha) => resolveCommit(root, sha));
  if (decision.kind === "reject") {
    rejectPush(decision.reason ?? "push rejected");
    return false;
  }
  if (decision.kind === "deletions-only") {
    console.log("check:push: push contains only branch deletions; no checks required");
    return false;
  }
  return true;
};

const announcePlan = ({ plan, changedCount }: PlanResult): void => {
  if (plan.kind === "full") {
    console.log(`check:push: running full checks (${plan.reason})`);
    return;
  }
  console.log(
    `check:push: new commits and changed files only, the full run happens once per wave; changed files: ${changedCount}`,
  );
};

const runPlan = async (plan: PushPlan): Promise<void> => {
  const summary = mergeParts(await runParts(plan.steps));
  console.log(
    `check:push summary: passed=${summary.passed.length} failed=${summary.failed.length} skipped=${summary.skipped.length}`,
  );
  if (summary.failed.length > 0) {
    console.error(`check:push failed steps: ${summary.failed.join(", ")}`);
    process.exitCode = 1;
  }
};

const main = async (): Promise<void> => {
  const args = process.argv.slice(2);
  const root = findRoot();
  process.chdir(root);
  const request = readPartRequest(args);
  if (request.error !== undefined) {
    rejectPush(request.error);
    return;
  }
  if (!pushNeedsChecks(root, args)) return;
  const prepared = preparePlan(root, args.includes("--full"), request.part);
  announcePlan(prepared);
  await runPlan(prepared.plan);
};

await main();
