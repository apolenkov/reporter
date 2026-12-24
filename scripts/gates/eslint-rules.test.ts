import { join, resolve } from "node:path";

import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { expect, test } from "vitest";

import { maxParamsRule } from "../../eslint-config/rules/max-params.ts";
import { noLocalReturnTypeRule } from "../../eslint-config/rules/no-local-return-type.ts";
import { testSyntaxPlugin } from "../../eslint-config/rules/test-syntax.ts";

const maxParamsRuleId = "weeklyreport/max-params";

test("the size budgets apply to production code, lint rules and test setup", async () => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });
  const rulesOf = async (file: string) =>
    ((await eslint.calculateConfigForFile(file)) as Linter.Config | undefined)?.rules;
  const severity = (rule: Linter.RuleEntry | undefined) => (Array.isArray(rule) ? rule[0] : rule);

  const production = await rulesOf(
    "apps/api/src/modules/reminders/reminders-2/reminders.service.ts",
  );
  expect(production?.["max-lines-per-function"]).toEqual([2, { max: 30 }]);
  expect(production?.[maxParamsRuleId]).toEqual([2, 4]);
  expect(production?.["max-depth"]).toEqual([2, 2]);
  expect(severity(production?.["max-params"])).toBe(0);

  const screen = await rulesOf("apps/web/src/shared/ui/report-shell/accordion-section.tsx");
  expect(screen?.["max-lines-per-function"]).toEqual([2, { max: 30 }]);
  expect(screen?.["max-depth"]).toEqual([2, 2]);

  for (const [file, lengthSeverity] of [
    ["eslint-config/core.ts", 2],
    ["scripts/gates/eslint-rules.test.ts", 0],
    ["apps/api/src/test-utils/test-env/test-env.setup.ts", 2],
  ] as const) {
    const rules = await rulesOf(file);
    expect(rules?.[maxParamsRuleId], file).toEqual([2, 4]);
    expect(severity(rules?.["max-lines-per-function"]), file).toBe(lengthSeverity);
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
  "e2e/setup/environment/agent-browser-version.test.ts",
  "e2e/setup/focus-diagnostic.probe.ts",
  "packages/shared/src/admin/reminder-policy.schema.test.ts",
  "prisma/seed.test.ts",
  "scripts/build-images.test.ts",
];

const body = "() => { expect(total).toBe(1); }";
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

const runners = {
  vitest: {
    file: "apps/api/src/app.module.test.ts",
    header: 'import { describe, expect, it, suite, test } from "vitest";\n',
    body: "() => { expect(run()).toBe(1); }",
    trivial: [
      "expect(true).toBe(true)",
      "expect(1).toBe(1)",
      "expect(true).toEqual(true)",
      'expect("a").toEqual("a")',
      "expect(true).toBeTruthy()",
    ],
  },
  node: {
    file: "e2e/setup/environment/agent-browser-version.test.ts",
    header:
      'import assert from "node:assert/strict";\nimport { describe, it, suite, test } from "node:test";\n',
    body: "() => { assert.equal(run(), 1); }",
    trivial: [
      "assert.ok(true)",
      "assert(true)",
      "assert.equal(1, 1)",
      "assert.strictEqual(true, true)",
      "assert.deepEqual([], [])",
    ],
  },
};

const ordinaryForms = (body: string, trivial: readonly string[]): readonly string[] => [
  ...["test", "it", "describe", "suite"].flatMap((root) =>
    ["only", "skip", "todo"].flatMap((mode) => [
      `${root}.${mode}("a", ${body});`,
      `${root}("a", { ${mode}: true }, ${body});`,
    ]),
  ),
  'it("a");',
  'test("a");',
  'test("a", { timeout: 1 });',
  'it("a", () => {});',
  'test("a", async () => {\n  // later\n});',
  'it("a", function () { /* later */ });',
  'it.each([1])("a %s", () => { /* later */ });',
  `describe("s", () => { it("a", ${body}); it("a", ${body}); });`,
  `test("a", ${body}); test("a", ${body});`,
  ...trivial.map((assertion) => `it("a", () => { ${assertion}; });`),
];

test.each(Object.values(runners))(
  "ESLint rejects each ordinary hollow or silenced form in $file",
  async ({ file, header, body, trivial }) => {
    const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });
    const config = (await eslint.calculateConfigForFile(file)) as Linter.Config | undefined;
    const rules = Object.fromEntries(
      Object.entries(config?.rules ?? {}).filter(
        ([name]) =>
          /^(?:test-syntax|vitest|node-test|sonarjs)\/|^no-empty-function$/.test(name) &&
          // Needs type information, which a source string does not have.
          name !== "vitest/unbound-method" &&
          // The shared header imports more than one case uses; that must not count as a report.
          name !== "sonarjs/unused-import",
      ),
    );
    const reports = (code: string) =>
      new Linter()
        .verify(
          header + code,
          {
            files: ["**/*.ts"],
            languageOptions: { parser: tseslint.parser },
            plugins: config?.plugins ?? {},
            rules,
          },
          { filename: "a.test.ts" },
        )
        .map((report) => report.ruleId ?? report.message);

    for (const code of ordinaryForms(body, trivial)) {
      expect(reports(code), code).not.toEqual([]);
    }
    expect(reports(`describe("s", () => { it("a", ${body}); it("b", ${body}); });`)).toEqual([]);
    expect(reports(`test("a", ${body});`)).toEqual([]);
  },
);

test("test files keep the restrictions of their layer next to the test syntax ban", async () => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "../..") });
  const rulesOf = async (file: string) =>
    ((await eslint.calculateConfigForFile(file)) as Linter.Config | undefined)?.rules;

  const helper = await rulesOf("packages/shared/src/test-utils.ts");
  expect(JSON.stringify(helper?.["no-restricted-syntax"])).toContain("kind='let'");
  const testFile = await rulesOf("apps/api/src/app.module.test.ts");
  expect(JSON.stringify(testFile?.["no-restricted-syntax"])).toContain("Reflect");
});
