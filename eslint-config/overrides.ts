import vitest from "@vitest/eslint-plugin";
import type { Linter } from "eslint";
import jsxA11y from "eslint-plugin-jsx-a11y";

import { NAMED_TEST_FILES, TEST_CONTOUR_IGNORES, TEST_SUPPORT_FILES } from "./test-contours.ts";

const unrestrictedTestContourRules: Linter.RulesRecord = {
  "max-lines": "off",
  "max-lines-per-function": "off",
  "max-params": "off",
  "weeklyreport/max-params": "off",
  complexity: "off",
  "sonarjs/cognitive-complexity": "off",
  "sonarjs/no-nested-functions": "off",
  "@typescript-eslint/no-magic-numbers": "off",
};

export const overrideConfig: Linter.Config[] = [
  {
    files: [
      "**/*.config.ts",
      "eslint-config/*.ts",
      "project-structure.config.ts",
      "knip.ts",
      ".dependency-cruiser.ts",
    ],
    rules: {
      "max-lines": "off",
      "max-lines-per-function": "off",
      "max-params": "off",
      "weeklyreport/max-params": "off",
      complexity: "off",
      // Config knobs (ports, thresholds, rule options) ARE the named values —
      // lifting them to consts above adds indirection, not clarity. Same for
      // repeated path/glob literals in override lists.
      "@typescript-eslint/no-magic-numbers": "off",
      "sonarjs/no-duplicate-string": "off",
      // Config and manifest tools load their config only by default export.
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
      ],
    },
  },
  {
    // Next.js App Router route modules, proxy and error boundaries require a
    // default export; keep the `let` ban in these production files, allow the
    // framework default export. Tests keep their usual exemptions.
    files: ["apps/web/src/app/**/*.{ts,tsx}", "apps/web/src/proxy.ts"],
    ignores: [...TEST_CONTOUR_IGNORES],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "VariableDeclaration[kind='let']",
          message:
            "Immutability regime: prefer const; restructure the binding instead of using let.",
        },
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
      ],
    },
  },
  {
    // k6 scenario entrypoints use a default export by the k6 execution contract.
    files: ["deploy/tester-kit/load/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
      ],
    },
  },
  {
    // Exception: this single shared test helper is the only place allowed to
    // use `Reflect.apply` — `rejectWith` must preserve arbitrary non-Error
    // rejection reasons instead of coercing them to Error, and `callUnchecked`
    // must call runtime guards with intentionally statically-invalid arguments.
    // Direct reject(reason) and inferred Reflect.apply return types fail the
    // lint/type gates, so reflection stays scoped to these two helpers. Tests
    // import them from `@weeklyreport/shared/test-utils` instead of keeping
    // local copies. The remaining restrictions (the `let` ban and named-export
    // rule) still apply here.
    files: ["packages/shared/src/test-utils.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "VariableDeclaration[kind='let']",
          message:
            "Immutability regime: prefer const; restructure the binding instead of using let.",
        },
        {
          selector: "ExportDefaultDeclaration",
          message: "Use a named export.",
        },
      ],
    },
  },

  // Tests keep type-aware safety and correctness checks, but product-only
  // structure/style budgets must not steer test design or product delivery.
  {
    files: [...NAMED_TEST_FILES],
    plugins: { vitest },
    rules: {
      // `expect(mock.method)` is the whole point of a spy assertion, but the
      // base rule cannot tell it from a genuine `this`-losing method capture,
      // so it demands a disable at every such site. The vitest rule
      // understands `expect` calls and flags everything else.
      "@typescript-eslint/unbound-method": "off",
      "vitest/unbound-method": "error",
      // Keep only failure-prevention rules; preference/style rules belong to
      // production code quality, not the test contour.
      "vitest/no-done-callback": "error",
      "vitest/no-duplicate-hooks": "error",
      // `.only` fails the run under CI but only reports a skip locally, so this
      // moves the failure to the editor.
      "vitest/no-focused-tests": "error",
      "vitest/no-identical-title": "error",
      "vitest/no-interpolation-in-snapshots": "error",
      "vitest/no-mocks-import": "error",
      // An expect outside a test body runs at collection time, so a failure
      // takes the whole file down with no test attributed to it.
      "vitest/no-standalone-expect": "error",
      "vitest/require-awaited-expect-poll": "error",
      "vitest/require-local-test-context-for-concurrent-snapshots": "error",
      "vitest/valid-describe-callback": "error",
      "vitest/valid-expect-in-promise": "error",
      ...Object.fromEntries(
        Object.keys(jsxA11y.configs.recommended.rules ?? {}).map((rule) => [rule, "off"]),
      ),
      // Tests have no size, function-length or complexity budgets. Their
      // quality is behavioral: useful assertions, deterministic isolation and
      // correctness-specific lint, not production structure metrics.
      ...unrestrictedTestContourRules,
      // Test literals (fixture counts, expected values, dates) are the
      // assertion itself — naming each one adds noise, not meaning.
      "@typescript-eslint/no-magic-numbers": "off",
      // test fixtures legitimately embed fake IPs and
      // fake secrets (10.0.0.x audit-log samples, dummy PDF-export passwords).
      // The rules stay `error` in src; tests are exempt by design.
      "sonarjs/no-hardcoded-ip": "off",
      "sonarjs/hardcoded-secret-signatures": "off",
      // Firings inherent to test code (the rules stay `error` in src):
      // intentional undefined args for input-boundary checks; idiomatic
      // duplicate render wrappers; bare .sort() in test assertions.
      "sonarjs/no-undefined-argument": "off",
      "sonarjs/no-identical-functions": "off",
      "sonarjs/no-alphabetical-sort": "off",
      // Repeated fixture strings are the test's vocabulary — lifting them to
      // consts obscures what each assertion literally checks.
      "sonarjs/no-duplicate-string": "off",
    },
  },
  // Support code shares the complexity exemptions; named-test rule exemptions stay above.
  {
    files: [...TEST_SUPPORT_FILES],
    rules: {
      ...unrestrictedTestContourRules,
    },
  },
];
