import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, test } from "vitest";

import { runParts, runSteps, splitIntoParts } from "./runner.ts";
import { type PushPlan, type SelectionInput, selectPushPlan } from "./selection.ts";
import {
  CHECK_PARTS,
  type CheckStep,
  ESLINT_CACHE_LOCATION,
  ESLINT_NODE_OPTIONS,
  FULL_CHECK_STEPS,
  PUSH_FULL_STEPS,
  stepsOfPart,
} from "./steps.ts";

const read = (path: string): string => readFileSync(resolve(path), "utf8");
const { scripts } = JSON.parse(read("package.json")) as {
  readonly scripts: Readonly<Record<string, string | undefined>>;
};

const baseInput = (overrides: Partial<SelectionInput> = {}): SelectionInput => ({
  changedFiles: [],
  originMainAvailable: true,
  ...overrides,
});

const plan = (changedFiles: readonly string[]): PushPlan =>
  selectPushPlan(baseInput({ changedFiles }));

const step = (changedFiles: readonly string[], id: string): CheckStep | undefined =>
  plan(changedFiles).steps.find((candidate) => candidate.id === id);

const node = (id: string, phase: number, code: number): CheckStep => ({
  id,
  command: process.execPath,
  args: ["-e", `process.exit(${code})`],
  phase,
});

describe("push selection", () => {
  test("a push runs only the identity, the secret scan, format and linters", () => {
    const files = ["apps/web/src/app/page.tsx", "apps/web/src/styles/app.css", "docs/sdlc.md"];
    expect(plan(files).kind).toBe("fast");
    expect(plan(files).steps.map(({ id }) => id)).toEqual([
      "identity:commits",
      "secrets:commits",
      "format:changed",
      "db:generate",
      "lint:changed",
      "stylelint:changed",
    ]);
  });

  test("the identity check is alone in the first phase", () => {
    const [first, ...others] = plan(["scripts/a.ts"]).steps;
    expect(first?.args).toEqual([
      "scripts/gates/push-checks/commit-identity.ts",
      "--commits",
      "origin/main..HEAD",
    ]);
    expect(others.every((other) => other.phase > (first?.phase ?? 0))).toBe(true);
    expect(step([], "secrets:commits")?.args).toEqual([
      "scripts/gates/secret-scan.ts",
      "--commits",
      "origin/main..HEAD",
    ]);
  });

  test("format and linters take the changed files of their kind", () => {
    const files = ["a.ts", "b.mjs", "c.css", "d.md"];
    expect(step(files, "format:changed")?.args.slice(-4)).toEqual(files);
    expect(step(files, "lint:changed")?.args.slice(-2)).toEqual(["a.ts", "b.mjs"]);
    expect(step(files, "lint:changed")?.args).not.toContain("--cache");
    expect(step(files, "lint:changed")?.env).toEqual({ NODE_OPTIONS: ESLINT_NODE_OPTIONS });
    expect(step(files, "stylelint:changed")?.args.slice(-1)).toEqual(["c.css"]);
  });

  test("a step without files is reported as skipped, never run on the whole tree", () => {
    const skipped = plan([])
      .steps.filter((candidate) => candidate.skipReason !== undefined)
      .map(({ id }) => id);
    expect(skipped).toEqual(["format:changed", "lint:changed", "stylelint:changed"]);
    expect(step(["docs/sdlc.md"], "db:generate")).toBeUndefined();
  });

  test.each([
    ["missing origin/main", baseInput({ originMainAvailable: false }), /origin\/main/u],
    [
      "git error",
      baseInput({ gitError: "no merge base" }),
      /git comparison failed: no merge base/u,
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("%s forces full checks after the identity check", (_label, input, pattern) => {
    const full = selectPushPlan(input);
    if (full.kind !== "full") throw new Error("expected full plan");
    expect(full.reason).toMatch(pattern);
    // The fallback is a push: the whole set, without the part names of the full run.
    expect(full.steps.slice(1)).toEqual(PUSH_FULL_STEPS);
    expect(PUSH_FULL_STEPS.map(({ id }) => id)).toEqual(FULL_CHECK_STEPS.map(({ id }) => id));
    expect(splitIntoParts(full.steps)).toHaveLength(1);
    expect(full.steps[0]?.args.at(-1)).toBe("--unpublished");
    expect(full.steps[0]?.phase).toBeLessThan(Math.min(...FULL_CHECK_STEPS.map((s) => s.phase)));
  });
});

describe("the steps of a run", () => {
  test("a failed first phase stops the later ones", async () => {
    const summary = await runSteps([node("later", 0, 0), node("identity", -1, 1)]);
    expect(summary).toEqual({ failed: ["identity"], passed: [], skipped: [] });
  });

  test("a command that cannot start is a failure", async () => {
    const missing = { id: "missing", command: "no-such-command", args: [], phase: 0 };
    expect((await runSteps([missing])).failed).toEqual(["missing"]);
  });
});

describe("the parts of a run", () => {
  test("a red part stops the parts after it and names its part", async () => {
    const parts = await runParts([
      { ...node("cheap-ok", 0, 0), part: "a" },
      { ...node("cheap-fail", 0, 1), part: "a" },
      { ...node("slow", 0, 0), part: "b" },
    ]);
    expect(parts.map((part) => [part.name, part.summary.failed])).toEqual([["a", ["cheap-fail"]]]);
  });

  test("steps without parts run as one quiet part, as a push does", async () => {
    const parts = await runParts([node("first", 0, 0), node("second", 1, 0)]);
    expect(parts).toHaveLength(1);
    expect(parts[0]?.summary.passed).toEqual(["first", "second"]);
  });
});

describe("single full check composition", () => {
  test("full steps retain every check", () => {
    expect(FULL_CHECK_STEPS.map((full) => full.id)).toEqual([
      "ls-lint",
      "format:check",
      "db:generate",
      "standards:verify",
      "lint:eslint",
      "lint:structure",
      "lint:stylelint",
      "lint:runtime-node",
      "lint:cleanliness",
      "unused",
      "layers",
      "copies",
      "typecheck",
      "spec:check",
      "audit:dependencies",
      "scan:secrets",
      "test:rest",
      "test:web",
      "build",
      "check:feedback-build",
    ]);
    expect(FULL_CHECK_STEPS.find((full) => full.id === "test:rest")?.phase).toBe(3);
    // The two test parts stay sequential in a push that falls back to the full set.
    expect(FULL_CHECK_STEPS.find((full) => full.id === "test:web")?.phase).toBe(4);
  });

  // The push no longer runs tests, so the full run has to reach every one of them.
  test("the full test script keeps every test set", () => {
    expect(scripts.test).toBe("pnpm test:rest && pnpm test:web");
    // Together the two halves run every package once: all but web, then web alone.
    expect(scripts["test:web"]).toBe("turbo run test --only --force --filter=@weeklyreport/web");
    const sets = [
      "turbo run test --filter='!@weeklyreport/web'",
      "vitest run --config vitest.prisma.config.ts",
      "pnpm test:cleanliness",
      "pnpm test:operations",
      "pnpm test:eslint-rules",
      "pnpm test:e2e-setup",
      "pnpm test:push-checks",
    ];
    for (const set of sets) expect(scripts["test:rest"]).toContain(set);
  });

  test("folder names are checked before turbo creates its log folders", () => {
    const names = FULL_CHECK_STEPS.find((full) => full.id === "ls-lint");
    const turboPhases = FULL_CHECK_STEPS.filter((full) =>
      ["db:generate", "typecheck", "test:rest", "test:web", "build"].includes(full.id),
    ).map((full) => full.phase);
    expect(turboPhases).toHaveLength(5);
    expect(names?.phase).toBeLessThan(Math.min(...turboPhases));
  });

  test("every full step is a script of the repository", () => {
    const named = FULL_CHECK_STEPS.filter((full) => full.args.length === 1);
    expect(named.map((full) => full.args[0] ?? "").filter((name) => !(name in scripts))).toEqual(
      [],
    );
  });

  test("the full set runs as ordered parts, the seconds-long checks first", () => {
    expect(splitIntoParts(FULL_CHECK_STEPS).map((part) => part.name)).toEqual([...CHECK_PARTS]);
    expect(stepsOfPart("quick").map(({ id }) => id)).toEqual([
      "ls-lint",
      "format:check",
      "db:generate",
      "standards:verify",
      "lint:structure",
      "lint:stylelint",
      "lint:runtime-node",
      "lint:cleanliness",
      "unused",
      "copies",
      "spec:check",
      "audit:dependencies",
      "scan:secrets",
    ]);
    expect(stepsOfPart("lint").map(({ id }) => id)).toEqual(["lint:eslint", "layers", "typecheck"]);
    expect(stepsOfPart("tests").map(({ id }) => id)).toEqual(["test:rest"]);
    expect(stepsOfPart("tests-web").map(({ id }) => id)).toEqual(["test:web"]);
    expect(stepsOfPart("build").map(({ id }) => id)).toEqual(["build", "check:feedback-build"]);
  });
  test("the feedback check runs after the production build completes", () => {
    const [build, feedback] = stepsOfPart("build");
    expect(feedback?.command).toBe("pnpm");
    expect(feedback?.args).toEqual(["check:feedback-build"]);
    expect(feedback?.phase).toBeGreaterThan(build?.phase ?? Number.POSITIVE_INFINITY);
  });

  test("a part can be run alone and no check is lost between the parts", () => {
    const partIds = CHECK_PARTS.flatMap((part) => stepsOfPart(part).map(({ id }) => id)).toSorted();
    expect(partIds).toEqual(FULL_CHECK_STEPS.map(({ id }) => id).toSorted());
  });

  test("a push runs as one quiet part, so it prints no part lines", () => {
    for (const steps of [PUSH_FULL_STEPS, plan(["apps/web/src/app/page.tsx"]).steps]) {
      expect(steps.every((step) => step.part === undefined)).toBe(true);
      expect(splitIntoParts(steps)).toHaveLength(1);
    }
  });

  test("package scripts share the runner and keep the lint guardrails", () => {
    expect(scripts["check:push"]).toBe("node --import tsx scripts/gates/push-checks/check-push.ts");
    expect(scripts["check:full"]).toBe(
      "node --import tsx scripts/gates/push-checks/check-push.ts --full",
    );
    const eslint = scripts["lint:eslint"] ?? "";
    expect(eslint).toContain(`NODE_OPTIONS=${ESLINT_NODE_OPTIONS}`);
    expect(eslint).toContain("--concurrency off");
    expect(eslint).toContain("--cache");
    expect(eslint).toContain(ESLINT_CACHE_LOCATION);
  });
});

describe("local gates", () => {
  // A gate that is renamed or shortened still exits 0, so the commands are fixed here.
  test("the local gates keep every step", () => {
    expect(scripts.check).toBe(
      "pnpm standards:verify && pnpm format:check && pnpm lint && pnpm layers && pnpm copies && pnpm typecheck && pnpm test",
    );
    expect(scripts["audit:dependencies"]).toBe(
      "pnpm audit --prod && pnpm audit --audit-level high",
    );
    expect(scripts["scan:secrets"]).toBe("node scripts/gates/secret-scan.ts");
    expect(scripts["test:coverage"]).toBe(
      "REQUIRED_INTEGRATION_DEPS=true pnpm --filter @weeklyreport/api test:coverage && pnpm --filter @weeklyreport/web test:coverage",
    );
    expect(scripts["test:integration"]).toBe(
      "REQUIRED_INTEGRATION_DEPS=true pnpm --filter @weeklyreport/api test:integration",
    );
    expect(scripts["db:migrate:reset"]).toBe(
      "tsx prisma/operations/migrate-reset.ts && tsx prisma/seeds/profiles/seed-profile-validate/seed-profile.ts full",
    );
  });

  test("the secret scan covers the tree and the history and proves both by a planted secret", () => {
    const scanner = read("scripts/gates/secret-scan.ts");
    expect(scanner).toMatch(/git\(root, "archive", "--format=tar"/u);
    expect(scanner).toMatch(/historyArgs\(root, revision\)/u);
    expect(scanner).toMatch(/assertControl\("fail", "secret in HEAD tree"/u);
    expect(scanner).toMatch(/assertControl\("fail", "history-only secret, history"/u);
  });

  test("the commit message and the pushed refs are checked by the hooks", () => {
    const hooks = read("lefthook.yml");
    expect(hooks).toContain("node scripts/gates/push-checks/commit-identity.ts --message {1}");
    expect(hooks).toContain('files: "echo lefthook.yml"');
  });

  test("GitLab does not repeat the checks that run locally and on GitHub", () => {
    expect(read(".gitlab-ci.yml")).not.toMatch(
      /\n(?:quality|coverage|api-integration|migrate-reset|production-build|secret-scan|dependency-scan|renovate|node-toolchain):/u,
    );
  });
});
