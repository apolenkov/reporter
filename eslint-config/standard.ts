// The shared code standard for the server, the packages and the tools.
// The screens (apps/web, packages/ui) join together with their redesign.
import vitest from "@vitest/eslint-plugin";
import type { Linter } from "eslint";

import { standardEslintConfig } from "../standards/eslint.ts";
import { SCREENS } from "./screens.ts";
import { TEST_SUPPORT_FILES } from "./test-contours.ts";

/** The repository keeps its own value of these rules; standards.local.json says why. */
const OWN_RULES = new Set([
  "max-lines-per-function",
  "max-params",
  "sonarjs/cognitive-complexity",
  // The lists of the repository are longer: they also ban `let` and Reflect.apply.
  "no-restricted-syntax",
]);

const omit = (record: object, isOmitted: (key: string) => boolean): object =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !isOmitted(key)));

/** Goes last, so the values of the standard replace weaker ones. The parser settings stay with the repository. */
export const standardConfig: Linter.Config[] = standardEslintConfig({
  rootDir: `${import.meta.dirname}/..`,
  // Fixture builders mirror the literal input values used by tests.
  literalIgnorePaths: TEST_SUPPORT_FILES,
  vitest,
}).map((config) => ({
  ...omit(config, (key) => key === "languageOptions"),
  ignores: [...(config.ignores ?? []), ...SCREENS],
  rules: { ...omit(config.rules ?? {}, (name) => OWN_RULES.has(name)) },
}));
