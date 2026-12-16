import { type CheckStep, ESLINT_FAST_ARGS, ESLINT_NODE_OPTIONS } from "./steps.ts";

export interface WorkspacePackage {
  readonly name: string;
  readonly dir: string;
  readonly dependencies: readonly string[];
}

export interface SelectionInput {
  readonly changedFiles: readonly string[];
  readonly existingFiles: readonly string[];
  readonly targetIsMain: boolean;
  readonly originMainAvailable: boolean;
  readonly gitError?: string;
  readonly packages: readonly WorkspacePackage[];
}

export interface FullPlan {
  readonly kind: "full";
  readonly reason: string;
}

export interface FastPlan {
  readonly kind: "fast";
  readonly affectedPackages: readonly string[];
  readonly steps: readonly CheckStep[];
}

export type PushPlan = FullPlan | FastPlan;

const LOCK_FILES = new Set(["pnpm-lock.yaml"]);
const CHECK_ROOTS = ["scripts/gates/", "eslint-config/"];
const CHECK_FILES = new Set([
  ".dependency-cruiser.ts",
  ".gitleaks.toml",
  ".gitleaksignore",
  ".jscpd.json",
  ".ls-lint.yml",
  ".stylelintrc.yml",
  "eslint.config.ts",
  "knip.ts",
  "project-structure.config.ts",
]);
const CONFIG_BASENAMES = new Set([
  ".dockerignore",
  ".editorconfig",
  ".gitattributes",
  ".gitignore",
  ".gitlab-ci.yml",
  ".nvmrc",
  ".prettierignore",
  ".stylelintignore",
  "commitlint.config.ts",
  "lefthook.yml",
  "package.json",
  "pnpm-workspace.yaml",
  "prettier.config.ts",
  "renovate.json",
  "turbo.json",
]);
const CONFIG_PATTERNS = [/^tsconfig[^/]*\.json$/u, /^vitest[^/]*\.config\.ts$/u, /^Dockerfile\./u];
const CONFIG_DIRECTORIES = [".github/", ".gitlab/", "deploy/"];
const MAX_REPORTED_PATHS = 3;
const FAST_FORMAT_ID = "format:changed";
const FAST_ESLINT_ID = "eslint:changed";
const FAST_STYLELINT_ID = "stylelint:changed";
const FAST_TYPECHECK_ID = "typecheck:affected";
const FAST_TEST_ID = "test:affected";
const FAST_SECRETS_ID = "secrets:commits";
const FAST_BOUNDARIES_ID = "boundaries";

const isConfigurationPath = (path: string): boolean => {
  const base = path.split("/").at(-1) ?? path;
  if (CONFIG_BASENAMES.has(path) || CONFIG_BASENAMES.has(base)) return true;
  if (CONFIG_DIRECTORIES.some((prefix) => path.startsWith(prefix))) return true;
  return CONFIG_PATTERNS.some((pattern) => pattern.test(base));
};

const fallbackCategory = (path: string): string | undefined => {
  if (LOCK_FILES.has(path)) return "lockfile";
  if (path === "prisma.config.ts" || path.startsWith("prisma/")) return "database schema";
  if (CHECK_ROOTS.some((prefix) => path.startsWith(prefix)) || CHECK_FILES.has(path)) {
    return "check definition";
  }
  return isConfigurationPath(path) ? "configuration" : undefined;
};

const fallbackReasonForFiles = (changedFiles: readonly string[]): string | undefined => {
  const grouped = new Map<string, string[]>();
  for (const path of changedFiles) {
    const category = fallbackCategory(path);
    if (category !== undefined) {
      grouped.set(category, [...(grouped.get(category) ?? []), path]);
    }
  }
  const reasons = [...grouped].map(
    ([category, paths]) => `changed ${category}: ${paths.slice(0, MAX_REPORTED_PATHS).join(", ")}`,
  );
  return reasons.length === 0 ? undefined : reasons.join("; ");
};

const isInsidePackage = (path: string, packages: readonly WorkspacePackage[]): boolean =>
  packages.some((pkg) => path === pkg.dir || path.startsWith(`${pkg.dir}/`));

const isRootDocument = (path: string): boolean => path.endsWith(".md");

export const affectedPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => {
  const initial = new Set(
    packages
      .filter((pkg) =>
        changedFiles.some((path) => path === pkg.dir || path.startsWith(`${pkg.dir}/`)),
      )
      .map((pkg) => pkg.name),
  );
  const affected = new Set(initial);
  let grew = true;
  while (grew) {
    grew = false;
    for (const pkg of packages) {
      const isDependent = pkg.dependencies.some((dependency) => affected.has(dependency));
      if (!affected.has(pkg.name) && isDependent) {
        affected.add(pkg.name);
        grew = true;
      }
    }
  }
  return packages.filter((pkg) => affected.has(pkg.name)).map((pkg) => pkg.name);
};

export const fullFallbackReason = (input: SelectionInput): string | undefined => {
  if (input.targetIsMain) return "push targets main";
  if (!input.originMainAvailable) return "origin/main is not available";
  if (input.gitError !== undefined) return `git comparison failed: ${input.gitError}`;
  const fileReason = fallbackReasonForFiles(input.changedFiles);
  if (fileReason !== undefined) return fileReason;
  const outside = input.changedFiles.filter(
    (path) => !isInsidePackage(path, input.packages) && !isRootDocument(path),
  );
  return outside.length === 0
    ? undefined
    : `changed paths outside workspace packages: ${outside.join(", ")}`;
};

const withSkip = (step: CheckStep, skipReason: string | undefined): CheckStep =>
  skipReason === undefined ? step : { ...step, skipReason };

const isEslintFile = (path: string): boolean => /\.(?:[cm]?[jt]sx?)$/u.test(path);

const buildFastSteps = (
  existingFiles: readonly string[],
  affectedPackages: readonly string[],
): readonly CheckStep[] => {
  const styleFiles = existingFiles.filter((path) => path.endsWith(".css"));
  const eslintFiles = existingFiles.filter(isEslintFile);
  const turboFilterArgs = affectedPackages.map((name) => `--filter=${name}`);
  const affectedSkip = affectedPackages.length === 0 ? "no affected workspace packages" : undefined;
  return [
    withSkip(
      {
        id: FAST_FORMAT_ID,
        command: "pnpm",
        args: ["exec", "prettier", "--check", "--ignore-unknown", ...existingFiles],
        phase: 2,
      },
      existingFiles.length === 0 ? "no changed files to format" : undefined,
    ),
    withSkip(
      {
        id: FAST_ESLINT_ID,
        command: "pnpm",
        args: [...ESLINT_FAST_ARGS, ...eslintFiles],
        phase: 2,
        env: { NODE_OPTIONS: ESLINT_NODE_OPTIONS },
      },
      eslintFiles.length === 0 ? "no changed script files" : undefined,
    ),
    withSkip(
      {
        id: FAST_STYLELINT_ID,
        command: "pnpm",
        args: ["exec", "stylelint", "--allow-empty-input", "--max-warnings", "0", ...styleFiles],
        phase: 2,
      },
      styleFiles.length === 0 ? "no changed stylesheets" : undefined,
    ),
    withSkip(
      {
        id: FAST_TYPECHECK_ID,
        command: "pnpm",
        args: [
          "exec",
          "turbo",
          "run",
          "typecheck",
          "--only",
          "--concurrency=2",
          ...turboFilterArgs,
        ],
        phase: 2,
      },
      affectedSkip,
    ),
    {
      id: FAST_SECRETS_ID,
      command: "node",
      args: ["scripts/gates/secret-scan.ts", "--commits", "origin/main..HEAD"],
      phase: 2,
    },
    {
      id: FAST_BOUNDARIES_ID,
      command: "pnpm",
      args: ["layers"],
      phase: 2,
    },
    // Tests create temporary source probes, so they run after the read-only checks.
    withSkip(
      {
        id: FAST_TEST_ID,
        command: "pnpm",
        args: ["exec", "turbo", "run", "test", "--only", "--concurrency=2", ...turboFilterArgs],
        phase: 3,
      },
      affectedSkip,
    ),
  ];
};

export const selectPushPlan = (input: SelectionInput): PushPlan => {
  const reason = fullFallbackReason(input);
  if (reason !== undefined) return { kind: "full", reason };
  const affectedPackages = affectedPackagesFor(input.changedFiles, input.packages);
  return {
    kind: "fast",
    affectedPackages,
    steps: buildFastSteps(input.existingFiles, affectedPackages),
  };
};
