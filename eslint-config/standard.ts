// The shared code standard. The web application keeps its own value of the rules it does not meet yet;
// packages/ui keeps the two rules where the repository is stricter. standards.local.json says why.
import vitest from "@vitest/eslint-plugin";
import type { Linter } from "eslint";

import { standardEslintConfig } from "../standards/eslint.ts";
import { testSyntaxRules } from "../standards/test-syntax.ts";
import { LITERAL_NUMBER_FILES } from "./budgets.ts";
import { DESIGN_CLASS_RESTRICTIONS } from "./rules/design-classes.ts";

const SYNTAX_RULE = "no-restricted-syntax";
const WEB = "apps/web/**";
const UI = "packages/ui/**";

const WEB_KEPT = new Set([
  // Stricter in the repository.
  "@typescript-eslint/ban-ts-comment",
  "@typescript-eslint/no-floating-promises",
  // Not met by the web application yet.
  "max-lines-per-function",
  "max-params",
  "max-depth",
  "complexity",
  "sonarjs/cognitive-complexity",
  "sonarjs/no-duplicate-string",
  "@typescript-eslint/no-magic-numbers",
  "@typescript-eslint/no-unused-vars",
  "@typescript-eslint/naming-convention",
  "@typescript-eslint/consistent-type-imports",
  "functional/no-let",
  "functional/no-classes",
  "functional/no-this-expressions",
  "no-param-reassign",
  "no-useless-escape",
  "no-extra-boolean-cast",
]);
const UI_KEPT = new Set([
  "@typescript-eslint/ban-ts-comment",
  "@typescript-eslint/no-floating-promises",
]);

const omit = (record: object, isOmitted: (key: string) => boolean): object =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !isOmitted(key)));

/** The parser settings stay with the repository; the syntax bans are merged below. */
const shared: Linter.Config[] = standardEslintConfig({
  rootDir: `${import.meta.dirname}/..`,
  literalIgnorePaths: LITERAL_NUMBER_FILES,
  vitest,
}).map((config) => omit(config, (key) => key === "languageOptions"));

const without = (config: Linter.Config, kept: ReadonlySet<string>): Linter.RulesRecord => ({
  ...omit(config.rules ?? {}, (name) => name === SYNTAX_RULE || kept.has(name)),
});

/** The shared blocks for one folder, without the rules that the folder keeps. */
const inside = (folder: string, kept: ReadonlySet<string>): Linter.Config[] =>
  shared.map((config) => ({
    ...config,
    files: (config.files ?? []).map((pattern) => [pattern, folder].flat()),
    rules: without(config, kept),
  }));

/** Goes last, so the values of the standard replace weaker ones. */
export const standardConfig: Linter.Config[] = [
  ...shared.map((config) => ({
    ...config,
    ignores: [...(config.ignores ?? []), WEB, UI],
    rules: without(config, new Set()),
  })),
  ...inside(WEB, WEB_KEPT),
  ...inside(UI, UI_KEPT),
];

/** The bans of the standard for a file of code: a named export and named colors. */
const [, ...standardBans] = shared.find((config) => config.rules?.[SYNTAX_RULE] !== undefined)
  ?.rules?.[SYNTAX_RULE] as [string, ...{ selector: string; message: string }[]];
const namedExport = standardBans.filter(({ selector }) => selector === "ExportDefaultDeclaration");
const namedColor = standardBans.filter((ban) => !namedExport.includes(ban));

/** Flat config replaces the options of a rule, so every list of the repository gets the color ban. */
export function withColorBan(configs: readonly Linter.Config[]): Linter.Config[] {
  return configs.map((config) => {
    const entry = config.rules?.[SYNTAX_RULE];
    if (!Array.isArray(entry)) return config;
    return { ...config, rules: { ...config.rules, [SYNTAX_RULE]: [...entry, ...namedColor] } };
  });
}

/** Tests state colors as literals; they take the test syntax bans instead. JavaScript has no list of its own. */
export const syntaxConfig: Linter.Config[] = [
  {
    files: ["**/*.{js,jsx,mjs,cjs}"],
    rules: { [SYNTAX_RULE]: ["error", ...standardBans] },
  },
  {
    files: ["**/*.{test,spec,check}.{ts,tsx,mts,cts}"],
    rules: {
      [SYNTAX_RULE]: [
        "error",
        ...namedExport,
        ...testSyntaxRules,
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
        ...DESIGN_CLASS_RESTRICTIONS,
      ],
    },
  },
];
