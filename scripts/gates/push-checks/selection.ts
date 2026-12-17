import { type CheckStep, ESLINT_FAST_ARGS, ESLINT_NODE_OPTIONS } from "./steps.ts";

export interface WorkspacePackage {
  readonly name: string;
  readonly dir: string;
  readonly dependencies: readonly string[];
  readonly hasTestScript: boolean;
  /** Tests and test helpers, relative to the package, that read files the import graph cannot see. */
  readonly fileReadingTests: readonly string[];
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
  readonly directPackages: readonly string[];
  readonly dependentPackages: readonly string[];
  readonly steps: readonly CheckStep[];
}

export type PushPlan = FullPlan | FastPlan;

export const PROTECTED_DOCUMENTS: readonly string[] = [
  "README.md",
  "docs/gitlab-ci.md",
  "docs/onboarding.md",
  "docs/onboarding-database.md",
  "docs/onboarding-environment.md",
  "docs/onboarding-openspec.md",
  "docs/operations-backups.md",
  "docs/operations-migrations.md",
  "docs/operations.md",
];

const MAX_REPORTED_PATHS = 10;
const FAST_FORMAT_ID = "format:changed";
const FAST_ESLINT_ID = "eslint:changed";
const FAST_STYLELINT_ID = "stylelint:changed";
const FAST_TYPECHECK_ID = "typecheck:affected";
const FAST_SECRETS_ID = "secrets:commits";
const FAST_BOUNDARIES_ID = "boundaries";
const FAST_DEPENDENT_TESTS_ID = "test:dependents";

const isProtectedDocument = (path: string): boolean => PROTECTED_DOCUMENTS.includes(path);

const isOrdinaryDocument = (path: string, packages: readonly WorkspacePackage[]): boolean => {
  if (isProtectedDocument(path)) return false;
  if (packages.some((pkg) => path === `${pkg.dir}/README.md`)) return true;
  if (path === "CHANGELOG.md" || path === "CONTRIBUTING.md") return true;
  return path.startsWith("docs/") && path.endsWith(".md");
};

const isInsidePackageSource = (path: string, packages: readonly WorkspacePackage[]): boolean =>
  packages.some((pkg) => path.startsWith(`${pkg.dir}/src/`));

const isAllowedFastPath = (path: string, packages: readonly WorkspacePackage[]): boolean =>
  isInsidePackageSource(path, packages) || isOrdinaryDocument(path, packages);

const fallbackReasonForFiles = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): string | undefined => {
  const refused = changedFiles.filter((path) => !isAllowedFastPath(path, packages));
  if (refused.length === 0) return undefined;
  const listed = refused.slice(0, MAX_REPORTED_PATHS).join(", ");
  return `changed paths outside package src and ordinary documents: ${listed}`;
};

const packagesTouchedBy = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly WorkspacePackage[] =>
  packages.filter((pkg) =>
    changedFiles.some((path) => path === pkg.dir || path.startsWith(`${pkg.dir}/`)),
  );

export const directPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => packagesTouchedBy(changedFiles, packages).map((pkg) => pkg.name);

export const affectedPackagesFor = (
  changedFiles: readonly string[],
  packages: readonly WorkspacePackage[],
): readonly string[] => {
  const direct = new Set(directPackagesFor(changedFiles, packages));
  const affected = new Set(direct);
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
  return fallbackReasonForFiles(input.changedFiles, input.packages);
};

const withSkip = (step: CheckStep, skipReason: string | undefined): CheckStep =>
  skipReason === undefined ? step : { ...step, skipReason };

const isEslintFile = (path: string): boolean => /\.(?:[cm]?[jt]sx?)$/u.test(path);

const directTestSteps = (directPackages: readonly WorkspacePackage[]): readonly CheckStep[] =>
  directPackages.map((pkg) =>
    withSkip(
      {
        id: `test:changed:${pkg.name}`,
        command: "pnpm",
        args: ["--dir", pkg.dir, "run", "test", "--changed", "origin/main"],
        phase: 3,
      },
      pkg.hasTestScript ? undefined : "package has no test script",
    ),
  );

// `--changed` follows imports only, so tests that open files themselves always run.
const fileReadingTestSteps = (directPackages: readonly WorkspacePackage[]): readonly CheckStep[] =>
  directPackages
    .filter((pkg) => pkg.hasTestScript && pkg.fileReadingTests.length > 0)
    .map((pkg) => ({
      id: `test:files:${pkg.name}`,
      command: "pnpm",
      args: ["--dir", pkg.dir, "exec", "vitest", "related", ...pkg.fileReadingTests, "--run"],
      phase: 3,
    }));

const dependentTestStep = (dependentPackages: readonly string[]): CheckStep =>
  withSkip(
    {
      id: FAST_DEPENDENT_TESTS_ID,
      command: "pnpm",
      args: [
        "exec",
        "turbo",
        "run",
        "test",
        "--only",
        "--concurrency=2",
        ...dependentPackages.map((name) => `--filter=${name}`),
      ],
      phase: 3,
    },
    dependentPackages.length === 0 ? "no dependent packages" : undefined,
  );

const buildFastSteps = (
  existingFiles: readonly string[],
  input: {
    readonly affectedPackages: readonly string[];
    readonly directPackages: readonly WorkspacePackage[];
    readonly dependentPackages: readonly string[];
  },
): readonly CheckStep[] => {
  const styleFiles = existingFiles.filter((path) => path.endsWith(".css"));
  const eslintFiles = existingFiles.filter(isEslintFile);
  const turboFilterArgs = input.affectedPackages.map((name) => `--filter=${name}`);
  const affectedSkip =
    input.affectedPackages.length === 0 ? "no affected workspace packages" : undefined;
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
    ...directTestSteps(input.directPackages),
    ...fileReadingTestSteps(input.directPackages),
    dependentTestStep(input.dependentPackages),
  ];
};

export const selectPushPlan = (input: SelectionInput): PushPlan => {
  const reason = fullFallbackReason(input);
  if (reason !== undefined) return { kind: "full", reason };
  const direct = packagesTouchedBy(input.changedFiles, input.packages);
  const directPackages = direct.map((pkg) => pkg.name);
  const affectedPackages = affectedPackagesFor(input.changedFiles, input.packages);
  const directSet = new Set(directPackages);
  const dependentPackages = affectedPackages.filter((name) => !directSet.has(name));
  return {
    kind: "fast",
    affectedPackages,
    directPackages,
    dependentPackages,
    steps: buildFastSteps(input.existingFiles, {
      affectedPackages,
      directPackages: direct,
      dependentPackages,
    }),
  };
};
