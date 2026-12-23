import vitest from "@vitest/eslint-plugin";
import type { Linter } from "eslint";
import nodeTest from "eslint-node-test";

import { DEFAULT_EXPORT_FILES } from "./budgets.ts";
import { DESIGN_CLASS_RESTRICTIONS } from "./rules/design-classes.ts";
import { testSyntaxPlugin } from "./rules/test-syntax.ts";
import { NAMED_TEST_FILES, TEST_CONTOUR_IGNORES, TEST_SUPPORT_FILES } from "./test-contours.ts";

const reflectRestriction = {
  selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
  message: "Do not use Reflect.apply; call the function directly or through a typed helper.",
};

// Long test scenarios keep setup, actions and assertions together.
const scenarioRules: Linter.RulesRecord = {
  "max-lines": "off",
  "max-lines-per-function": "off",
  // Fixtures assert literal dates, counts and boundary values.
  "@typescript-eslint/no-magic-numbers": "off",
};

export const overrideConfig: Linter.Config[] = [
  {
    files: [
      "eslint.config.ts",
      "knip.ts",
      ".dependency-cruiser.ts",
      "prettier.config.ts",
      "stylelint.config.ts",
      "playwright.config.ts",
      "apps/web/*.config.ts",
      ...DEFAULT_EXPORT_FILES,
    ],
    rules: {
      // Config and manifest tools load their config only by default export.
      "no-restricted-syntax": ["error", reflectRestriction],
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
        reflectRestriction,
        ...DESIGN_CLASS_RESTRICTIONS,
      ],
    },
  },
  {
    // next-intl's build plugin loads the request config module by its default export.
    files: ["apps/web/src/i18n/request.ts"],
    rules: {
      "no-restricted-syntax": ["error", reflectRestriction],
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
      ...scenarioRules,
      // Expected strings and sorted fixture keys recur across independent assertions.
      "sonarjs/no-alphabetical-sort": "off",
      "sonarjs/no-duplicate-string": "off",
    },
  },
  // Shared test syntax standard: no only, todo or silent skip in any test directory.
  {
    // e2e also registers tests in helper files such as *.probe.ts.
    files: [...TEST_CONTOUR_IGNORES, "e2e/**/*.ts"],
    plugins: { "test-syntax": testSyntaxPlugin, "node-test": nodeTest },
    rules: {
      "test-syntax/banned": "error",
      // Ready node:test rules; they look only at files that import node:test. Empty bodies,
      // trivial assertions and duplicate titles also come from the sonarjs preset.
      "node-test/no-only-test": "error",
      "node-test/no-skip-test": "error",
      "node-test/no-todo-test": "error",
      "node-test/no-identical-title": "error",
      "node-test/no-constant-assertion": "error",
      // Reports a test without a function or with an empty one.
      "node-test/prefer-todo": "error",
    },
  },
  {
    files: [...TEST_CONTOUR_IGNORES],
    // These run on node:test, where vitest rules would reject a guarded t.skip().
    ignores: ["e2e/**", "**/*.fixture.test.ts"],
    plugins: { vitest },
    rules: {
      // Also reports a test without a function.
      "vitest/no-disabled-tests": "error",
      "vitest/warn-todo": "error",
      // Turns toEqual(true) into toBe(true), which sonarjs/no-trivial-assertions rejects.
      "vitest/prefer-to-be": "error",
    },
  },
  // Fixture builders mirror the literal input values used by tests.
  { files: [...TEST_SUPPORT_FILES], rules: { "@typescript-eslint/no-magic-numbers": "off" } },
  // The structure manifest lists the complete repository tree.
  { files: ["project-structure.config.ts"], rules: { "max-lines": "off" } },
  // Shared fixtures contain complete scenarios for integration tests.
  {
    files: [
      "apps/api/src/modules/pdf-export/pdf-export-2/pdf-export.service.fixtures.ts",
      "e2e/lead-form/completion.fixtures.ts",
      "e2e/lead-form/overview/overview.fixtures.ts",
    ],
    rules: { "max-lines": "off" },
  },
  // Fixture factories assemble whole scenarios in one call.
  {
    files: [
      "apps/api/src/modules/pdf-export/pdf-export-2/pdf-export.service.fixtures.ts",
      "apps/api/src/modules/pdf-export/pdf-export.contract.fixtures.ts",
      "apps/api/src/modules/report-sections/application/lead-form/lead-form.cross-author-scoping.fixtures.ts",
      "apps/api/src/test-utils/agentation-contract-server.ts",
      "apps/web/src/features/period/ui/periods-tab/periods-tab.test-harness.tsx",
      "apps/web/src/features/report-pages/ui/lead/chrome/lead-form-toolbar-layout/lead-form.fill-from-toolbar.fixtures.tsx",
      "apps/web/src/features/report-pages/ui/lead/shell/lead-form-load-test-harness.tsx",
      "apps/web/src/test-utils/query-state.ts",
      "prisma/seeds/advanced/seed-advanced-2/seed-advanced.stage-ownership.fixtures.ts",
    ],
    rules: { "max-lines-per-function": "off" },
  },
  // Test factories mirror multi-argument application callbacks.
  {
    files: [
      "apps/api/src/bootstrap/auth-workspace-hydration.contract.test.ts",
      "apps/api/src/infrastructure/bullmq/email-reminder.processor.fixtures.ts",
      "apps/api/src/infrastructure/bullmq/pdf-export/pdf-export.processor.performs-no-scoped-write.test.ts",
      "apps/api/src/infrastructure/bullmq/pdf-export/pdf-export.processor.propagates-renderer-failure-without.test.ts",
      "apps/api/src/infrastructure/bullmq/pdf-export/pdf-export.processor.records-current-attempt-s.test.ts",
      "apps/api/src/infrastructure/bullmq/pdf-export/pdf-export.processor.test.ts",
      "apps/api/src/infrastructure/trpc/reports-compiled-history-viewer/reports-latest-for-viewer.integration.test.ts",
      "apps/api/src/modules/period/infrastructure/period-creator.scheduler.test.ts",
      "apps/api/src/modules/period/tests/lifecycle-write-analyzer.ts",
      "apps/api/src/modules/reminders/policy-applicator.test.ts",
      "apps/api/src/modules/search/application/report-assistant/report-assistant.service.fixtures.ts",
      "apps/api/src/modules/search/infrastructure/openai-compatible/report-search.prisma-repository.integration.test.ts",
      "apps/api/src/test-utils/agentation-contract-server.ts",
      "apps/web/src/features/report-pages/ui/lead/shell/retained-record-copy-form/use-lead-form-data.fixture.ts",
      "apps/web/src/features/report-pages/ui/weekly/archive-restore-actions.test.tsx",
      "apps/web/src/features/report-pages/ui/weekly/weekly-report-page-view/weekly-report-page.author.scenarios-3.test.tsx",
      "e2e/lead-form/overview/overview.fixtures.ts",
      "e2e/lead-form/tests/lifecycle/item-limits.ts",
      "scripts/gates/operations/tester-kit-start/tester-kit-walk.test.ts",
      "scripts/ui-crawl/pairwise/report-statistics.test.ts",
    ],
    rules: { "weeklyreport/max-params": "off" },
  },
  // Scenario builders cover multiple independent input variants.
  {
    files: [
      "apps/web/src/features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures.tsx",
      "scripts/gates/eslint-rules.test.ts",
      "scripts/gates/operations/helm-chart/local-prod-certificate.test.ts",
    ],
    rules: { complexity: "off" },
  },
  // Test orchestration models multiple conditional outcomes.
  {
    files: [
      "apps/api/src/modules/admin/admin/admin.serializes-snapshot-restore-before.integration.test.ts",
      "apps/api/src/modules/period/tests/lifecycle-write-analyzer.ts",
      "apps/web/src/features/product-feedback/agentation-sync.contract.test.tsx",
      "apps/web/src/features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures.tsx",
      "e2e/lead-form/tests/lifecycle/field-limits.ts",
      "e2e/setup/archived-fill.test.ts",
      "prisma/operations/create-e2e-database.test.ts",
      "prisma/seed.test.ts",
      "prisma/seeds/profiles/seed-profile-validate.test.ts",
      "prisma/seeds/simple/seed-simple/seed-simple.test.ts",
      "scripts/gates/operations/agentation-boundary.test.ts",
      "scripts/gates/operations/helm-chart/local-prod-certificate.test.ts",
      "scripts/gates/operations/tester-kit-start/tester-kit-walk.test.ts",
    ],
    rules: { "sonarjs/cognitive-complexity": "off" },
  },
  // Transaction proxy tests intercept callbacks inside nested mocks.
  {
    files: [
      "apps/api/src/modules/activity/activity.prisma-repository.integration.test.ts",
      "apps/api/src/modules/admin/admin/admin.head-reporting-group-consistency.integration.test.ts",
      "apps/api/src/modules/ai-prompts/infrastructure/ai-prompt.repository.activation-race.integration.test.ts",
      "apps/api/src/modules/report-sections/infrastructure/lead-form/lead-form.prisma-repository.integration.test.ts",
      "apps/api/src/modules/review/infrastructure/review-lead-comment.integration.test.ts",
    ],
    rules: { "sonarjs/no-nested-functions": "off" },
  },
  // Network tests require literal synthetic address samples.
  {
    files: [
      "apps/api/src/infrastructure/prisma/e2e-destructive-target.property.test.ts",
      "apps/api/src/infrastructure/trpc/tests/audit-events.test.ts",
      "apps/api/src/lib/audit-logger.period-events.test.ts",
      "apps/api/src/lib/audit-logger.test.ts",
      "apps/api/src/modules/product-feedback/agentation/product-feedback.handler.test.ts",
      "prisma/guards/destructive-guard.test.ts",
    ],
    rules: { "sonarjs/no-hardcoded-ip": "off" },
  },
  // Independent test suites repeat isolated setup callbacks.
  {
    files: [
      "apps/api/src/modules/report-sections/infrastructure/item-outcome-source-freshness/item-outcome.transaction.test.ts",
      "apps/web/src/features/admin/model/timezone-options/use-stage-assignments.test.tsx",
      "apps/web/src/features/admin/ui/use-products-tab-state/users-tab.test.tsx",
      "apps/web/src/features/report-pages/ui/head/head-report-shell.additional-1.test.tsx",
      "apps/web/src/features/report-pages/ui/head/head-report-shell.scenarios-2.test.tsx",
      "apps/web/src/features/report-pages/ui/lead-report-assistant.test.tsx",
      "apps/web/src/features/report-pages/ui/lead/shell/use-overview-record-editor/use-overview-record-editor.test.tsx",
    ],
    rules: { "sonarjs/no-identical-functions": "off" },
  },
  // The role prop selects an application user role on a React component.
  {
    files: [
      "apps/web/src/features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form-visibility.test.tsx",
      "apps/web/src/shared/ui/navigation/desktop-nav.test.tsx",
      "apps/web/src/shared/ui/style/sheet-clearance.test.tsx",
    ],
    rules: { "jsx-a11y/aria-role": "off" },
  },
  // Container handlers delegate events from nested interactive controls.
  {
    files: [
      "apps/web/src/features/report-pages/ui/lead/shell/overview-placement-confirmation/overview-plan-composer.tsx",
      "apps/web/src/features/report-sections/ui/item-inline-editor/item-inline-editor.tsx",
      "apps/web/src/features/report-sections/ui/item-inline-editor/overview-entry-line.tsx",
      "apps/web/src/features/report-sections/ui/overview-week-grid/report-health-pulse.tsx",
      "apps/web/src/features/report-sections/ui/status-overview-inline-item-editor/status-overview-inline-item-form.tsx",
      "apps/web/src/features/report-sections/ui/status-overview-item-metadata/status-overview-item-preview.tsx",
      "apps/web/src/features/report-sections/ui/status-overview-outcome-audit/status-overview-reason-row.tsx",
      "apps/web/src/features/report-sections/ui/status-overview-status-input/status-overview-status-input.tsx",
      "apps/web/src/features/slides/ui/slide-article-grid/slide-article-rows.tsx",
      "apps/web/src/features/slides/ui/slide-layout/status-slide-deck.tsx",
      "apps/web/src/shared/ui/report-shell/lock-badge.tsx",
    ],
    rules: { "jsx-a11y/no-noninteractive-element-interactions": "off" },
  },
  // Conditional rendering and fallback expressions preserve lazy evaluation.
  {
    files: [
      "apps/api/src/infrastructure/bullmq/email-reminder/pdf-export-reconciliation.scheduler.isolates-state-lookup-failure.test.ts",
      "apps/api/src/infrastructure/bullmq/email-reminder/pdf-export-reconciliation.scheduler.test.ts",
      "apps/web/src/features/period/ui/periods-action-icon-row/periods-tab-icons.tsx",
      "apps/web/src/features/report-pages/ui/lead/shell/use-open-work-register/use-overview-readiness.ts",
      "apps/web/src/features/report-pages/ui/weekly/use-weekly-report-page.ts",
      "apps/web/src/features/report-sections/model/item-card-style.ts",
      "apps/web/src/features/review/ui/comments/record-comments.tsx",
      "apps/web/src/features/review/ui/section-verdict-control/section-verdict-control.tsx",
      "apps/web/src/shared/ui/report-shell/report-breadcrumb/scope-toggle.tsx",
      "scripts/ui-crawl/config.ts",
    ],
    rules: { "sonarjs/no-nested-conditional": "off" },
  },
];
