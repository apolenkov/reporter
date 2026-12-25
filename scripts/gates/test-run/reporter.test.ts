import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

import { describe, expect, it, onTestFinished } from "vitest";
import { parse } from "yaml";

import { allowedSkips, judgeRun } from "./reporter.ts";

const root = resolve(import.meta.dirname, "../../..");

const sources = {
  green: 'test("runs", () => {});\n',
  red: 'test("runs", () => {});\ntest.skip("silenced", () => {});\n',
  todo: 'test("runs", () => {});\ntest.todo("later");\n',
};

interface RunOptions {
  readonly minimum: number;
  readonly filters?: readonly string[];
  readonly extra?: NodeJS.ProcessEnv;
  readonly flags?: readonly string[];
}

const run = (
  runner: "vitest" | "node",
  source: string,
  { minimum, filters = [], extra = {}, flags = [] }: RunOptions,
) => {
  const cwd = mkdtempSync(join(tmpdir(), `${runner}-`));
  onTestFinished(() => {
    rmSync(cwd, { recursive: true, force: true });
  });
  const header = runner === "node" ? 'import { test } from "node:test";\n' : "";
  writeFileSync(join(cwd, "sample.test.mjs"), header + source);
  const environment: NodeJS.ProcessEnv = {
    ...process.env,
    TEST_MIN_EXECUTED: String(minimum),
    ...extra,
  };
  if (!("TEST_MIN_WITH_FILTERS" in extra)) delete environment.TEST_MIN_WITH_FILTERS;
  // A nested node --test run would otherwise report to this process instead of its reporter.
  delete environment.NODE_TEST_CONTEXT;
  const args =
    runner === "vitest"
      ? [
          join(root, "node_modules/vitest/vitest.mjs"),
          "run",
          "--config",
          join(root, "vitest.base.config.ts"),
          "--root",
          cwd,
          "--globals",
          "--maxWorkers=1",
          ...filters,
          ...flags,
        ]
      : [
          "--test",
          ...flags,
          `--test-reporter=${join(root, "scripts/gates/test-run/reporter.ts")}`,
          "--test-reporter-destination=stderr",
          "sample.test.mjs",
        ];
  return spawnSync(process.execPath, args, { cwd, env: environment, encoding: "utf8" });
};

describe.each(["vitest", "node"] as const)("%s run result", (runner) => {
  it("passes when every test ran", () => {
    const result = run(runner, sources.green, { minimum: 1 });
    expect(result.stderr).not.toContain("Test run rejected");
    expect(result.status).toBe(0);
  });

  it.each([
    ["a skipped test", { source: sources.red, minimum: 1, problem: "> silenced" }],
    ["a todo test", { source: sources.todo, minimum: 1, problem: "> later" }],
    [
      "too few tests",
      { source: sources.green, minimum: 2, problem: "executed 1 tests, expected at least 2" },
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("fails on %s", (_case, { source, minimum, problem }) => {
    const result = run(runner, source, { minimum });
    expect(result.stderr).toContain(problem);
    expect(result.status).toBe(1);
  });
});

describe("documented browser acceptance of changed screens", () => {
  it("keeps the reporter and a positive planned test count on the selected-file command", () => {
    const operations = readFileSync(join(root, "docs/operations.md"), "utf8");
    const command =
      operations
        .split("```bash")
        .map((block) => block.split("```")[0] ?? "")
        .find(
          (block) =>
            block.includes("pnpm exec node --import tsx --test --test-concurrency=1") &&
            block.includes("<files>"),
        ) ?? "";
    expect(command).toMatch(/TEST_MIN_EXECUTED=[1-9]\d* pnpm exec node/u);
    expect(command).toContain("--test-reporter=spec --test-reporter-destination=stdout");
    expect(command).toContain("--test-reporter=./scripts/gates/test-run/reporter.ts");
    expect(command).toContain("--test-reporter-destination=stderr <files>");
  });
});

describe("a run of chosen files", () => {
  it("has no floor", () => {
    const result = run("vitest", sources.green, { minimum: 2, filters: ["sample"] });
    expect(result.stderr).not.toContain("Test run rejected");
    expect(result.status).toBe(0);
  });

  it("keeps the floor of a script that passes the files itself", () => {
    const result = run("vitest", sources.green, {
      minimum: 2,
      filters: ["sample"],
      extra: { TEST_MIN_WITH_FILTERS: "1" },
    });
    expect(result.stderr).toContain("executed 1 tests, expected at least 2");
    expect(result.status).toBe(1);
  });
});

// The test commands of package scripts that miss a floor, or pass files without keeping it.
const unguarded = (scripts: readonly string[]): readonly string[] =>
  scripts
    .flatMap((script) => script.split("&&"))
    .filter((command) => /vitest run|node .*--test /u.test(command))
    .filter(
      (command) =>
        // A name pattern switches the checks of the run off, so no script may carry one.
        /\s(?:-t|--testNamePattern|--test-name-pattern)(?:\s|=)/u.test(command) ||
        !/TEST_MIN_EXECUTED=[1-9]/u.test(command) ||
        (/vitest run.* scripts\//u.test(command) && !command.includes("TEST_MIN_WITH_FILTERS=1 ")),
    );

describe("the floor of each suite", () => {
  it("is set by every package script that runs tests", () => {
    const manifests = [
      "",
      "apps/api",
      "apps/web",
      "packages/shared",
      "packages/report-persistence",
    ];
    const scripts = manifests.flatMap((folder) => {
      const manifest = readFileSync(join(root, folder, "package.json"), "utf8");
      return Object.values((JSON.parse(manifest) as { scripts: Record<string, string> }).scripts);
    });

    expect(scripts.length).toBeGreaterThan(0);
    expect(unguarded(scripts)).toEqual([]);
  });

  it.each([
    "vitest run",
    "TEST_MIN_EXECUTED=0 vitest run",
    "TEST_MIN_EXECUTED=5 vitest run -t pass",
    "TEST_MIN_EXECUTED=5 vitest run --testNamePattern=pass",
    "TEST_MIN_EXECUTED=5 vitest run scripts/gates/push-checks",
    "pnpm exec node --import tsx --test 'e2e/**/*.test.ts'",
  ])("is missed by %s", (command) => {
    expect(unguarded([command])).toEqual([command]);
  });
});

describe("a sharded node run", () => {
  it("fails without a floor", () => {
    const result = run("node", sources.green, { minimum: 0, flags: ["--test-shard=1/1"] });
    expect(result.stderr).toContain("a sharded run needs TEST_MIN_EXECUTED");
    expect(result.status).toBe(1);
  });

  it("passes with a floor it meets", () => {
    expect(run("node", sources.green, { minimum: 1, flags: ["--test-shard=1/1"] }).status).toBe(0);
  });
});

describe("a sharded vitest run", () => {
  it("fails without a floor", () => {
    const result = run("vitest", sources.green, { minimum: 0, flags: ["--shard=1/1"] });
    expect(result.stderr).toContain("a sharded run needs TEST_MIN_EXECUTED");
    expect(result.status).toBe(1);
  });

  it("passes with a floor it meets", () => {
    expect(run("vitest", sources.green, { minimum: 1, flags: ["--shard=1/1"] }).status).toBe(0);
  });
});

describe("the browser e2e shards in CI", () => {
  it("give every shard its own floor", () => {
    const workflow = parse(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8")) as {
      jobs: {
        "browser-e2e": {
          strategy: {
            matrix: { shard: number[]; include: { shard: number; "min-tests": number }[] };
          };
          steps: { name?: string; env?: Record<string, string> }[];
        };
      };
    };
    const { strategy, steps } = workflow.jobs["browser-e2e"];
    const floors = new Map(
      strategy.matrix.include.map((entry) => [entry.shard, entry["min-tests"]]),
    );

    for (const shard of strategy.matrix.shard) expect(floors.get(shard)).toBeGreaterThan(0);
    expect(steps.find(({ name }) => name === "Run browser e2e shard")?.env).toEqual({
      TEST_MIN_EXECUTED: expect.stringContaining("matrix.min-tests") as string,
    });
  });
});

describe("named skips", () => {
  const skip = { file: "a.test.ts", names: ["suite > case"], reason: "why", when: () => true };
  const test = { file: join(root, "a.test.ts"), name: "suite > case" };

  it("accepts a listed skip while its condition holds", () => {
    expect(judgeRun(1, [test], { minimum: 1, allowed: [skip] })).toEqual([]);
  });

  it("rejects a listed skip when its condition does not hold", () => {
    const allowed = [{ ...skip, when: () => false }];
    expect(judgeRun(1, [test], { minimum: 1, allowed })).toHaveLength(1);
  });

  it.each([{ names: [] }, { names: [""] }, { names: ["suite > case", " "] }])(
    "fails the run on a listed skip with a blank name: $names",
    ({ names }) => {
      expect(judgeRun(1, [], { minimum: 1, allowed: [{ ...skip, names }] })).toEqual([
        "allowed skip without a test name: a.test.ts",
      ]);
    },
  );

  it("rejects a new test in a file that has listed skips", () => {
    for (const { file } of allowedSkips) {
      const added = { file: join(root, file), name: "a new test" };
      expect(judgeRun(1, [added], { minimum: 1 }), file).toHaveLength(1);
    }
  });

  it("never accepts a listed test that is todo", () => {
    const todo = [{ ...test, todo: true }];
    expect(judgeRun(1, todo, { minimum: 1, allowed: [skip] })).toHaveLength(1);
  });

  it("rejects a floor that is not a number", () => {
    expect(judgeRun(1, [], { minimum: Number.NaN, allowed: [] })).toHaveLength(1);
  });
});
