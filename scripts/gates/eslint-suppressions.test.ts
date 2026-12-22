import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { expect, test } from "vitest";

import { maxParamsRule } from "../../eslint-config/max-params.ts";
import { noLocalReturnTypeRule } from "../../eslint-config/no-local-return-type.ts";
import { testSyntaxPlugin } from "../../eslint-config/rules/test-syntax.ts";

const maxParamsRuleId = "weeklyreport/max-params";

test("ESLint rejects new excess and requires pruning fixed budgets", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const eslint = new ESLint({ cwd: repository });
  const production = (await eslint.calculateConfigForFile(
    "apps/api/src/modules/reminders/reminders-2/reminders.service.ts",
  )) as Linter.Config | undefined;
  expect(production?.rules?.["max-lines-per-function"]).toEqual([
    2,
    { max: 80, skipBlankLines: true, skipComments: true },
  ]);
  expect(production?.rules?.[maxParamsRuleId]).toEqual([2, 4]);
  expect(production?.rules?.["max-depth"]).toEqual([2, 3]);
  const nativeRule = production?.rules?.["max-params"];
  expect(Array.isArray(nativeRule) ? nativeRule[0] : nativeRule).toBe(0);

  for (const file of [
    "eslint-config/core.ts",
    "scripts/gates/eslint-suppressions.test.ts",
    "apps/api/src/test-utils/test-env/test-env.setup.ts",
  ]) {
    const config = (await eslint.calculateConfigForFile(file)) as Linter.Config | undefined;
    expect(config?.rules?.[maxParamsRuleId]).toEqual([2, 4]);
    const lengthRule = config?.rules?.["max-lines-per-function"];
    expect(Array.isArray(lengthRule) ? lengthRule[0] : lengthRule).toBe(
      file.endsWith(".test.ts") ? 0 : 2,
    );
  }

  const manifest = JSON.parse(await readFile(join(repository, "package.json"), "utf8")) as {
    scripts: Record<string, string>;
  };
  const normalFlags = manifest.scripts["lint:eslint"]?.includes("--pass-on-unpruned-suppressions")
    ? ["--pass-on-unpruned-suppressions"]
    : [];
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve("eslint/package.json")), "bin/eslint.js");
  const root = await mkdtemp(join(tmpdir(), "weeklyreport-eslint-suppressions-"));
  const file = join(root, "existing.js");
  const longFunction = (name: string, lines = 81) =>
    `function ${name}() {\n${"void 0;\n".repeat(lines - 2)}}\n`;
  const crowded = "function crowded(a,b,c,d,e) { return a; }\n";
  const boundary = `${longFunction("boundary", 80)}function permitted(a,b,c,d) { return a; }\n`;
  const existing = boundary + longFunction("existing") + crowded;

  const lint = (expectedExit: number, flags: string[] = normalFlags) => {
    const result = spawnSync(
      process.execPath,
      [cli, ".", "--max-warnings", "0", "--format", "json", ...flags],
      { cwd: root, encoding: "utf8" },
    );
    expect(result.error).toBeUndefined();
    expect(result.status, result.stderr).toBe(expectedExit);
    if (expectedExit === 2) {
      expect(result.stderr).toContain("--prune-suppressions");
    }
    const results = JSON.parse(result.stdout) as ESLint.LintResult[];
    return results.flatMap((result) => result.messages.map(({ ruleId }) => ruleId));
  };

  try {
    await writeFile(
      join(root, "eslint.config.mjs"),
      `import { maxParamsRule } from ${JSON.stringify(
        pathToFileURL(join(repository, "eslint-config/max-params.ts")).href,
      )};
export default [{
  plugins: { weeklyreport: { rules: { "max-params": maxParamsRule } } },
  rules: ${JSON.stringify({
    "max-lines-per-function": production?.rules?.["max-lines-per-function"],
    [maxParamsRuleId]: production?.rules?.[maxParamsRuleId],
    "no-var": production?.rules?.["no-var"],
  })} }];`,
    );
    await writeFile(file, existing);
    expect(
      lint(0, ["--suppress-rule", "max-lines-per-function", "--suppress-rule", maxParamsRuleId]),
    ).toEqual([]);
    const suppressions = await readFile(join(root, "eslint-suppressions.json"), "utf8");
    expect(JSON.parse(suppressions)).toEqual({
      "existing.js": {
        "max-lines-per-function": { count: 1 },
        [maxParamsRuleId]: { count: 1 },
      },
    });
    expect(lint(0)).toEqual([]);

    for (const { source, errors } of [
      {
        source: existing + longFunction("excess"),
        errors: ["max-lines-per-function", "max-lines-per-function"],
      },
      {
        source: `${existing}function excess(a,b,c,d,e) { return a; }\n`,
        errors: [maxParamsRuleId, maxParamsRuleId],
      },
      { source: `${existing}var unrelated = 0;\n`, errors: ["no-var"] },
    ]) {
      await writeFile(file, source);
      expect(lint(1)).toEqual(errors);
    }
    await writeFile(file, boundary + crowded);
    for (const baseline of [
      suppressions,
      JSON.stringify({ "existing.js": { [maxParamsRuleId]: { count: 2 } } }),
    ]) {
      await writeFile(join(root, "eslint-suppressions.json"), baseline);
      expect(lint(2)).toEqual([]);
      expect(await readFile(join(root, "eslint-suppressions.json"), "utf8")).toBe(baseline);
      expect(lint(0, ["--prune-suppressions"])).toEqual([]);
      expect(JSON.parse(await readFile(join(root, "eslint-suppressions.json"), "utf8"))).toEqual({
        "existing.js": { [maxParamsRuleId]: { count: 1 } },
      });
      expect(lint(0)).toEqual([]);
    }
    expect(normalFlags).toEqual([]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("max-params preserves native boundaries and exempts only imported Nest DI", () => {
  const linter = new Linter();
  const lint = (source: string, ruleId: string) =>
    linter.verify(
      source,
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        plugins: { weeklyreport: { rules: { "max-params": maxParamsRule } } },
        rules: { [ruleId]: ["error", 4] },
      },
      { filename: "boundary.ts" },
    );
  const constructor = "constructor(a,b,c,d,e) {}";
  const typed = "a: unknown, b: unknown, c: unknown, d: unknown, e: unknown";
  const cases = [
    { source: "function allowed(a,b,c,d) {}", expected: 0, native: 0 },
    { source: "function crowded(a,b,c,d,e) {}", expected: 1, native: 1 },
    { source: "const crowded = (a,b,c,d,e) => a;", expected: 1, native: 1 },
    {
      source: "const crowded = function(a,b,c,d,e) {};",
      expected: 1,
      native: 1,
    },
    {
      source: `type SharedCallback = (${typed}) => void;`,
      expected: 1,
      native: 1,
    },
    {
      source: `declare function crowded(${typed}): void;`,
      expected: 1,
      native: 1,
    },
    { source: `class Plain { ${constructor} }`, expected: 1, native: 1 },
    ...["Injectable", "Controller", "Catch", "Module"].map((marker) => ({
      source: `import { ${marker} } from "@nestjs/common";
@${marker}() class Provider { ${constructor} }`,
      expected: 0,
      native: 1,
    })),
    {
      source: `import { Injectable as Service } from "@nestjs/common";
@Service() class Provider { ${constructor} crowded(a,b,c,d,e) {} }`,
      expected: 1,
      native: 2,
    },
    {
      source: `import * as Nest from "@nestjs/common";
@Nest.Injectable() class Provider { ${constructor} }`,
      expected: 0,
      native: 1,
    },
    {
      source: `import * as Nest from "@nestjs/common";
@(Nest["Injectable"]()) class Provider { ${constructor} }`,
      expected: 0,
      native: 1,
    },
    {
      source: `import * as Nest from "@nestjs/common";
const marker = "Injectable";
@(Nest[marker]()) class Provider { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    ...["Inject", "Optional"].map((marker) => ({
      source: `import { ${marker} as Parameter } from "@nestjs/common";
class Provider { constructor(@Parameter() private readonly a: unknown,b,c,d,e) {} }`,
      expected: 0,
      native: 1,
    })),
    {
      source: `import * as Nest from "@nestjs/common";
class Provider { constructor(@Nest.Inject("token") a,b,c,d,e) {} }`,
      expected: 0,
      native: 1,
    },
    {
      source: `import { Inject } from "@nestjs/common";
class Provider { constructor(@Inject("token") Inject,b,c,d,e) {} }`,
      expected: 0,
      native: 1,
    },
    {
      source: `function Injectable() {}
@Injectable() class Fake { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { Injectable } from "other-package";
@Injectable() class Fake { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { Injectable as Service } from "@nestjs/common";
function create(Service: unknown) { @Service() class Fake { ${constructor} } }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import * as Nest from "@nestjs/common";
function create(Nest: unknown) { @Nest.Injectable() class Fake { ${constructor} } }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import type { Injectable } from "@nestjs/common";
@Injectable() class Fake { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { type Injectable } from "@nestjs/common";
@Injectable() class Fake { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { Inject } from "@nestjs/common";
@Inject() class Fake { ${constructor} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { Injectable } from "@nestjs/common";
class Fake { constructor(@Injectable() a,b,c,d,e) {} }`,
      expected: 1,
      native: 1,
    },
    {
      source: `import { Module } from "@nestjs/common";
@Module({ providers: [{ useFactory: (a,b,c,d,e) => a }] }) class Provider {}`,
      expected: 1,
      native: 1,
    },
    {
      source: "function allowed(this: void,a,b,c,d) {}",
      expected: 0,
      native: 0,
    },
    {
      source: "function crowded(this: unknown,a,b,c,d) {}",
      expected: 1,
      native: 1,
    },
    {
      source: "type Allowed = (this: void,a,b,c,d) => void;",
      expected: 0,
      native: 0,
    },
    {
      source: "declare function crowded(this: unknown,a,b,c,d): void;",
      expected: 1,
      native: 1,
    },
  ];
  for (const { source, expected, native } of cases) {
    const actual = lint(source, maxParamsRuleId);
    const reference = lint(source, "max-params");
    expect(actual, source).toHaveLength(expected);
    expect(reference, source).toHaveLength(native);
    for (const message of [...actual, ...reference]) {
      expect(message.fatal, source).not.toBe(true);
      expect(message.messageId, source).toBe("exceed");
    }
  }
});

test("no-local-return-type resolves names by scope and catches aliases", () => {
  const linter = new Linter();
  const lint = (source: string) =>
    linter.verify(
      source,
      {
        files: ["**/*.ts"],
        languageOptions: { parser: tseslint.parser },
        plugins: { weeklyreport: { rules: { "no-local-return-type": noLocalReturnTypeRule } } },
        rules: { "weeklyreport/no-local-return-type": "error" },
      },
      { filename: "scope.ts" },
    );
  const shadowed = `import { foo } from "./foo";
export type Imported = ReturnType<typeof foo>;
export function viaImport(): ReturnType<typeof foo> { return foo(); }
export function viaLocal() {
  const foo = (): number => 1;
  return function inner(): ReturnType<typeof foo> { return foo(); };
}
`;
  expect(lint(shadowed).map((message) => [message.ruleId, message.line])).toEqual([
    ["weeklyreport/no-local-return-type", 6],
  ]);

  const alias = `export function localFn(): number { return 1; }
type Local = ReturnType<typeof localFn>;
`;
  expect(lint(alias).map((message) => [message.ruleId, message.line])).toEqual([
    ["weeklyreport/no-local-return-type", 2],
  ]);
});

test("repo lint config rejects same-file ReturnType returns and Reflect.apply", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const eslint = new ESLint({ cwd: repository });
  const [result] = await eslint.lintText(
    `export function localTarget(): number {\n  return 1;\n}\nexport function wrapper(): ReturnType<typeof localTarget> {\n  return localTarget();\n}\nexport const reflected: unknown = Reflect.apply(Math.max, undefined, [1, 2]);\n`,
    { filePath: join(repository, "apps/api/src/main.ts") },
  );
  const ruleIds = result?.messages.map((message) => message.ruleId) ?? [];
  expect(ruleIds).toContain("weeklyreport/no-local-return-type");
  expect(ruleIds).toContain("no-restricted-syntax");
});

const testSyntaxFiles = [
  "apps/api/src/app.module.test.ts",
  "apps/web/src/shared/ui/navigation/desktop-nav.test.tsx",
  "e2e/setup/agent-browser-version.test.ts",
  "e2e/setup/focus-diagnostic.probe.ts",
  "packages/shared/src/admin/reminder-policy.schema.test.ts",
  "prisma/seed.test.ts",
  "scripts/build-images.test.ts",
];

const body = "() => { expect(1).toBe(1); }";
const disabledTests = [
  'test.todo("a");',
  'it.todo("a");',
  `test.only("a", ${body});`,
  `it.skip("a", ${body});`,
  `describe.skip("a", ${body});`,
  `test("a", { skip: true }, ${body});`,
  `test("a", { todo: true }, ${body});`,
  `test("a", { only: true }, ${body});`,
  `describe("a", { todo: true }, ${body});`,
  `it.concurrent.only("a", ${body});`,
  'it.concurrent.todo("a");',
  `it.concurrent("a", { skip: true }, ${body});`,
  `it.each([1])("a %s", { skip: true }, ${body});`,
  `it.for([1])("a %s", { todo: true }, ${body});`,
  `it.skipIf(false)("a", { todo: true }, ${body});`,
  `it.skipIf(false).concurrent.each([1])("a %s", { skip: true }, ${body});`,
  `test.describe.only("a", ${body});`,
  'test("a", (t) => { t.skip("reason"); });',
  `if (ready) it("a", ${body});`,
  `if (ready) it.concurrent("a", ${body});`,
  `if (ready) it.each([1])("a %s", ${body});`,
  `ready ? it.skipIf(false)("a", ${body}) : null;`,
  `ready && it("a", ${body});`,
  `if (ready) test.describe.serial("a", ${body});`,
];
const runningTests = [
  `test("adds", ${body});`,
  `test("a", { skip: false }, ${body});`,
  `it.skipIf(process.platform === "win32")("a", ${body});`,
  'test("a", (t) => { if (!ready) { t.skip("service is unreachable"); return; } });',
  'test("a", () => { if (ready) test.info(); });',
  'test("a", () => { expect(/a/.test("a") && ready).toBe(true); });',
];

test.each(testSyntaxFiles)("ESLint rejects silenced tests in %s", async (file) => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });
  const config = (await eslint.calculateConfigForFile(file)) as Linter.Config | undefined;
  const linter = new Linter();
  const rejected = (code: string) =>
    linter.verify(code, {
      languageOptions: { parser: tseslint.parser },
      plugins: { "test-syntax": testSyntaxPlugin },
      rules: { "test-syntax/banned": config?.rules?.["test-syntax/banned"] ?? "off" },
    }).length;

  for (const code of disabledTests) {
    expect(rejected(code), code).toBeGreaterThan(0);
  }
  for (const code of runningTests) {
    expect(rejected(code), code).toBe(0);
  }
});

test("test files keep the restrictions of their layer next to the test syntax ban", async () => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });
  const rulesOf = async (file: string) =>
    ((await eslint.calculateConfigForFile(file)) as Linter.Config | undefined)?.rules;

  const helper = await rulesOf("packages/shared/src/test-utils.ts");
  expect(JSON.stringify(helper?.["no-restricted-syntax"])).toContain("kind='let'");
  const testFile = await rulesOf("apps/api/src/app.module.test.ts");
  expect(JSON.stringify(testFile?.["no-restricted-syntax"])).toContain("Reflect");
});
