import { join, resolve } from "node:path";

import { ESLint } from "eslint";
import stylelint from "stylelint";
import { expect, test } from "vitest";

test("repo lint config rejects raw colours and px values in UI class strings", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const eslint = new ESLint({ cwd: repository });
  const files = [
    "apps/web/src/features/organization/ui/ai-provider-form-actions/ai-provider-operation-error.tsx",
    "packages/ui/src/components/ui/button.tsx",
  ];
  const classStrings = [
    { value: "bg-[#123456]", hint: /hex.*design token/iu },
    { value: "text-[rgb(0,0,0)]", hint: /rgb.*design token/iu },
    { value: "bg-[RGB(0_0_0)]", hint: /rgb.*design token/iu },
    { value: "text-[hsl(0_0%_0%)]", hint: /colour function.*design token/iu },
    { value: "bg-[red]", hint: /named.*design token/iu },
    { value: "inset-ring-red-500", hint: /palette.*design token/iu },
    { value: "text-shadow-red-500", hint: /palette.*design token/iu },
    { value: "text-red-600", hint: /palette.*design token/iu },
    { value: "!bg-red-500", hint: /palette.*design token/iu },
    { value: "text-[13px]", hint: /type scale.*text-compact/iu },
    { value: "min-w-[136px]", hint: /px value.*spacing scale/iu },
    { value: "w-[10PX]", hint: /px value.*spacing scale/iu },
    { value: "max-[641px]:flex", hint: /px value.*spacing scale/iu },
    { value: "grid-cols-[3px_minmax(0,1fr)]", hint: /px value.*spacing scale/iu },
  ];
  const wrappers = [
    (value: string) => `<div className="${value}" />`,
    (value: string) => `<Panel contentClassName="${value}" />`,
    (value: string) => `<div className={\`${value}\`} />`,
    (value: string) => `cn("flex", "${value}")`,
    (value: string) => `cva("flex", { variants: { tone: { bad: "${value}" } } })`,
    (value: string) => `(() => { const CELL_CLASS = "${value}"; return CELL_CLASS; })()`,
    (value: string) => `(() => { const CELL_CLASS_NAME = "${value}"; return CELL_CLASS_NAME; })()`,
  ];
  // One line per case, so a message names the case it belongs to.
  const cases = classStrings.flatMap(({ value, hint }) =>
    wrappers.map((wrap) => ({ code: wrap(value), hint })),
  );
  const bad = cases.map(({ code }, index) => `export const view${index} = ${code};`).join("\n");
  const restricted = (
    messages: readonly {
      readonly ruleId?: string | null;
      readonly message: string;
      readonly line: number;
    }[],
  ) => messages.filter((message) => message.ruleId === "no-restricted-syntax");

  for (const filePath of files) {
    const [rejected] = await eslint.lintText(bad, { filePath });
    const messages = restricted(rejected?.messages ?? []);
    expect(messages.map(({ line }) => line)).toEqual(cases.map((_, index) => index + 1));
    for (const [index, { code, hint }] of cases.entries()) {
      expect(messages[index]?.message, `${filePath}: ${code}`).toMatch(hint);
    }
    const good = `export const view = (
  <div
    className="flex flex-wrap text-compact text-[var(--color-primary)] bg-[var(--color-surface-hover)]/70"
  >
    <span className={cn("text-sm text-foreground", "hover:bg-muted")} />
    <span className="before:content-['10px'] bg-[url('/img/16px.png')]" />
  </div>
);
export const variants = cva("rounded-[var(--radius-pill)] text-base", {
  variants: { tone: { danger: "text-destructive", warning: "text-status-at-risk-fg" } },
});
`;
    const [result] = await eslint.lintText(good, { filePath });
    expect(restricted(result?.messages ?? []), filePath).toEqual([]);
  }
});

test("repo lint config rejects classes and custom properties nobody defines", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const eslint = new ESLint({ cwd: repository });
  const guarded = new Set([
    "better-tailwindcss/no-unknown-classes",
    "weeklyreport/known-custom-properties",
  ]);
  const cases = [
    { code: `<div className="animate-in" />`, unknown: "animate-in" },
    { code: `<div className="flex rounded-huge" />`, unknown: "rounded-huge" },
    { code: `<Panel contentClassName="text-9xl" />`, unknown: "text-9xl" },
    { code: `cn("flex", { "bg-missing": true })`, unknown: "bg-missing" },
    { code: `(() => { const CELL_CLASS = "p-huge"; return CELL_CLASS; })()`, unknown: "p-huge" },
    {
      code: `(() => { const CELL_CLASS_NAME = "p-huge"; return CELL_CLASS_NAME; })()`,
      unknown: "p-huge",
    },
    {
      code: `(() => { const classNames = { a: "p-huge" }; return classNames; })()`,
      unknown: "p-huge",
    },
    { code: `<div className="css" />`, unknown: "css" },
    { code: `<div className="text-[var(--color-red-500)]" />`, unknown: "--color-red-500" },
    { code: `<div className="bg-[var(--color-missing)]" />`, unknown: "--color-missing" },
    { code: `<div className="z-(--layer-missing)" />`, unknown: "--layer-missing" },
    { code: `{ color: "var(--color-missing, red)" }`, unknown: "--color-missing" },
    { code: `(slot: string) => \`var(--missing-family-\${slot})\``, unknown: "--missing-family-" },
  ];
  const good = `export const view = (
  <div
    className="card-surface skeleton group z-(--layer-tooltip) w-(--radix-popper-anchor-width) bg-[var(--color-card)] [--column:4rem] basis-[var(--column)]"
    style={{ color: "var(--color-primary)" }}
  />
);
export const author = (slot: string): string => \`var(--slide-author-\${slot})\`;
export const shift = (node: HTMLElement): string => {
  node.style.setProperty("--runtime-shift", "1rem");
  return "var(--runtime-shift)";
};
`;
  const files = [
    "apps/web/src/features/organization/ui/ai-provider-form-actions/ai-provider-operation-error.tsx",
    "packages/ui/src/components/ui/button.tsx",
  ];
  for (const filePath of files) {
    const lint = async (code: string) => {
      const [result] = await eslint.lintText(code, { filePath });
      return (result?.messages ?? []).filter(
        ({ ruleId }) => ruleId !== null && guarded.has(ruleId),
      );
    };
    const messages = await lint(
      cases.map(({ code }, index) => `export const view${index} = ${code};`).join("\n"),
    );
    expect(messages.map(({ line }) => line)).toEqual(cases.map((_, index) => index + 1));
    for (const [index, { unknown }] of cases.entries()) {
      expect(messages[index]?.message).toContain(unknown);
    }
    expect(await lint(good), filePath).toEqual([]);
  }
});

test("stylelint keeps raw colours inside theme and print styles and checks custom properties", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const lintStyles = async (file: string, code: string) => {
    const result = await stylelint.lint({
      code,
      codeFilename: join(repository, file),
      configFile: join(repository, ".stylelintrc.yml"),
      cwd: repository,
    });
    return result.results[0]?.warnings ?? [];
  };
  const sample = "apps/web/src/styles/sample.css";

  expect(
    (await lintStyles(sample, "a {\n  color: #fff;\n}\n")).map((warning) => warning.rule),
  ).toEqual(["color-no-hex"]);
  expect(
    (await lintStyles(sample, "a {\n  color: rgb(0 0 0);\n}\n")).map((warning) => warning.rule),
  ).toEqual(["function-disallowed-list"]);
  expect(
    (await lintStyles(sample, "a {\n  color: var(--missing-token);\n}\n")).map(
      (warning) => warning.rule,
    ),
  ).toEqual(["no-unknown-custom-properties"]);
  expect(
    await lintStyles(
      sample,
      "a {\n  color: var(--color-primary);\n  background: var(--color-card);\n}\n",
    ),
  ).toEqual([]);
  expect(
    await lintStyles("packages/ui/src/styles/theme.css", "@theme {\n  --color-sample: #fff;\n}\n"),
  ).toEqual([]);
  expect(
    await lintStyles(
      "apps/web/src/styles/print.css",
      "@media print {\n  body {\n    background: #fff;\n    color: #000;\n  }\n}\n",
    ),
  ).toEqual([]);
});

test("repo lint config rejects raw values in inline styles and tables named otherwise", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const eslint = new ESLint({ cwd: repository });
  const filePath =
    "apps/web/src/features/organization/ui/ai-provider-form-actions/ai-provider-operation-error.tsx";
  const lint = async (code: string) => {
    const [result] = await eslint.lintText(code, { filePath });
    return (result?.messages ?? []).filter(
      ({ ruleId }) => ruleId === "weeklyreport/raw-design-values",
    );
  };
  const cases = [
    `<p style={{ color: "#ff0000" }} />`,
    `<p style={{ minHeight: "60px" }} />`,
    `<p style={{ minHeight: 150 }} />`,
    `(() => { const TONES = { bad: "text-red-600" }; return TONES; })()`,
    `(() => { const TONES = { bad: "w-[13px]" }; return TONES; })()`,
    `(() => { const MIN_HEIGHT = "52px"; return MIN_HEIGHT; })()`,
    `(() => { const PANEL_WIDTH = "60px"; return PANEL_WIDTH; })()`,
    `<p style={{ paddingInline: "13px" }} />`,
    `<p style={{ blockSize: 50 }} />`,
    "<p style={{ minHeight: `60px` }} />",
    `(x: number) => <p style={{ minHeight: x > 1 ? "60px" : "4rem" }} />`,
    `(x?: string) => <p style={{ width: x ?? "60px" }} />`,
    `(x: number) => <p style={{ width: \`\${x}px\` }} />`,
    `<p style={{ "minHeight": "60px" }} />`,
    `(x: boolean) => <p style={{ minHeight: x ? 60 : 0 }} />`,
    `<p style={{ marginTop: -8 }} />`,
    `<p style={{ flexBasis: "60px" }} />`,
    `<p style={{ lineHeight: "20px" }} />`,
    `<p style={{ height: "60px" as const }} />`,
  ];
  const bad = cases.map((code, index) => `export const view${index} = ${code};`).join("\n");

  expect((await lint(bad)).map(({ line }) => line)).toEqual(cases.map((_, index) => index + 1));
  expect(
    await lint(`export const view = (
  <p style={{ borderLeft: "3px solid var(--color-primary)", paddingLeft: "calc(1rem - 3px)", top: 0, lineHeight: 1.5 }} />
);
export const line = (() => { const RING_WIDTH = "1.5px"; return RING_WIDTH; })();
export const shifted = (border: number) => <p style={{ paddingLeft: \`calc(1rem - \${border}px)\`, width: \`\${border}rem\` }} />;
`),
  ).toEqual([]);
});

test("stylelint ignores a comment that would switch a rule off", async () => {
  const repository = resolve(import.meta.dirname, "../..");
  const result = await stylelint.lint({
    code: "/* stylelint-disable color-no-hex */\na {\n  color: #fff;\n}\n",
    codeFilename: join(repository, "apps/web/src/styles/sample.css"),
    configFile: join(repository, ".stylelintrc.yml"),
    cwd: repository,
  });

  expect(result.results[0]?.warnings.map((warning) => warning.rule)).toEqual(["color-no-hex"]);
});
