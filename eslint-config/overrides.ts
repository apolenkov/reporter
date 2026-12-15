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
      "no-restricted-syntax": "off",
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
      ],
    },
  },
  {
    // k6 scenario entrypoints use a default export by the k6 execution contract.
    files: ["deploy/tester-kit/load/**/*.ts"],
    rules: { "no-restricted-syntax": "off" },
  },
  {
    // Dev-only DB reset invokes the workspace package manager pnpm via
    // spawnSync with shell:false on purpose; resolving pnpm from PATH is the
    // intended local-dev contract.
    files: ["prisma/operations/reset-hard.ts"],
    rules: { "sonarjs/no-os-command-from-path": "off" },
  },
  {
    // Exception (explicit-module-boundary-types): the whole codebase relies on
    // TypeScript return-type inference at module boundaries; adding ~930
    // annotations is an unrelated large-scale refactor.
    files: [
      "apps/**/*.{ts,tsx}",
      "e2e/**/*.ts",
      "scripts/**/*.ts",
      "prisma/**/*.ts",
      "deploy/**/*.ts",
      "packages/**/*.{ts,tsx}",
    ],
    rules: { "@typescript-eslint/explicit-module-boundary-types": "off" },
  },
  {
    // Exception (no-invalid-void-type): these callback contracts intentionally
    // use the idiomatic `void | Promise<...>` union so callers may await an
    // optional async handler; TypeScript allows the union.
    files: [
      "apps/web/src/features/organization/ui/ai-provider-card.tsx",
      "apps/web/src/features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form-unfinished-save.test.tsx",
      "apps/web/src/features/report-sections/ui/status-overview-inline-item-editor/status-overview-item-handlers.ts",
    ],
    rules: { "@typescript-eslint/no-invalid-void-type": "off" },
  },
  {
    // Exception (no-nested-ternary, no-continue): JSX/data-mapping in this
    // legacy codebase intentionally uses nested conditionals (sonarjs/no-
    // nested-conditional is already off for the same reason) and bounded
    // parser/scanner loops use early continue; rewriting them is a separate
    // refactor from the tooling standard adoption.
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-nested-ternary": "off",
      "no-continue": "off",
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
      "@typescript-eslint/prefer-promise-reject-errors": "off",
      "sonarjs/no-hardcoded-ip": "off",
      "sonarjs/hardcoded-secret-signatures": "off",
      // firings inherent to test code (the rules stay `error`
      // in src). http:// fixtures for local collectors/IP URLs; intentional
      // undefined args for input-boundary checks; idiomatic duplicate render
      // wrappers; bare .sort() in test assertions.
      "sonarjs/no-clear-text-protocols": "off",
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
      // The cluster-internal renderer URL is plaintext inside the test/unit
      // environment by design (no test contacts it); the production rule stays on.
      "sonarjs/no-clear-text-protocols": "off",
      // Test-utils reject synthetic non-Error reasons for abort/error mapping.
      "@typescript-eslint/prefer-promise-reject-errors": "off",
    },
  },
];
