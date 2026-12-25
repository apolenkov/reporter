// What a push checks on this machine: who signed the new commits, a secret scan of them, and the
// format and linters of the changed files. Everything else belongs to the full run (`check:full`).
import {
  type CheckStep,
  DB_GENERATE_STEP,
  ESLINT_CHANGED_ARGS,
  ESLINT_NODE_OPTIONS,
  PUSH_FULL_STEPS,
} from "./steps.ts";

export interface SelectionInput {
  /** Changed files that exist in the tree as regular files. */
  readonly changedFiles: readonly string[];
  readonly originMainAvailable: boolean;
  readonly gitError?: string;
}

export interface FullPlan {
  readonly kind: "full";
  readonly reason: string;
  readonly steps: readonly CheckStep[];
}

export interface FastPlan {
  readonly kind: "fast";
  readonly steps: readonly CheckStep[];
}

export type PushPlan = FullPlan | FastPlan;

const LINTABLE = /\.[cm]?[jt]sx?$/u;
const IDENTITY_SCRIPT = "scripts/gates/push-checks/commit-identity.ts";
// Alone in the first phase: a wrong address stops the push before anything slow starts.
const IDENTITY_PHASE = -1;

const identityStep = (args: readonly string[]): CheckStep => ({
  id: "identity:commits",
  command: "node",
  args: [IDENTITY_SCRIPT, ...args],
  phase: IDENTITY_PHASE,
});

const SECRETS_STEP: CheckStep = {
  id: "secrets:commits",
  command: "node",
  args: ["scripts/gates/secret-scan.ts", "--commits", "origin/main..HEAD"],
  phase: 1,
};

// Without a comparison with origin/main the changed files are unknown, so everything runs here.
export const fullFallbackReason = (input: SelectionInput): string | undefined => {
  if (!input.originMainAvailable) return "origin/main is not available";
  if (input.gitError !== undefined) return `git comparison failed: ${input.gitError}`;
  return undefined;
};

const filesStep = (step: CheckStep, files: readonly string[]): CheckStep =>
  files.length === 0
    ? { ...step, skipReason: "no changed files of this kind" }
    : { ...step, args: [...step.args, ...files] };

const lintStep = (files: readonly string[]): CheckStep =>
  filesStep(
    {
      id: "lint:changed",
      command: "pnpm",
      args: ESLINT_CHANGED_ARGS,
      env: { NODE_OPTIONS: ESLINT_NODE_OPTIONS },
      phase: 2,
    },
    files,
  );

const formatStep = (files: readonly string[]): CheckStep =>
  filesStep(
    {
      id: "format:changed",
      command: "pnpm",
      args: ["exec", "prettier", "--check", "--ignore-unknown"],
      phase: 1,
    },
    files,
  );

const stylelintStep = (files: readonly string[]): CheckStep =>
  filesStep(
    {
      id: "stylelint:changed",
      command: "pnpm",
      args: ["exec", "stylelint", "--allow-empty-input", "--max-warnings", "0"],
      phase: 2,
    },
    files,
  );

const changedFileSteps = (files: readonly string[]): readonly CheckStep[] => {
  const lintable = files.filter((path) => LINTABLE.test(path));
  return [
    formatStep(files),
    // Typed lint rules read the generated Prisma client.
    ...(lintable.length === 0 ? [] : [DB_GENERATE_STEP]),
    lintStep(lintable),
    stylelintStep(files.filter((path) => path.endsWith(".css"))),
  ];
};

export const selectPushPlan = (input: SelectionInput): PushPlan => {
  const reason = fullFallbackReason(input);
  if (reason !== undefined) {
    return {
      kind: "full",
      reason,
      steps: [identityStep(["--unpublished"]), ...PUSH_FULL_STEPS],
    };
  }
  return {
    kind: "fast",
    steps: [
      identityStep(["--commits", "origin/main..HEAD"]),
      SECRETS_STEP,
      ...changedFileSteps(input.changedFiles),
    ],
  };
};
