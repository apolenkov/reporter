// Files that do not meet a limit of the shared standard yet. Each keeps the earlier value of the
// repository; standards.local.json carries the same paths with the number of places. A file leaves
// its list when it is refactored; new files get the standard.
import type { Linter } from "eslint";

const REMINDERS_SERVICE = "apps/api/src/modules/reminders/reminders-2/reminders.service.ts";

/** Functions above 30 lines. */
const LONG_FUNCTION_FILES = [
  "apps/api/src/bootstrap/auto-carry-over/jobs-service.ts",
  "apps/api/src/infrastructure/bullmq/email-reminder/email-reminder.processor.ts",
  "apps/api/src/modules/admin/admin-reopen-request-lifecycle/admin-settings.queries.ts",
  "apps/api/src/modules/auth/dev-login.routes.ts",
  "apps/api/src/modules/email/render-template.ts",
  "apps/api/src/modules/reminders/reminders-2/reminders.scheduler.ts",
  REMINDERS_SERVICE,
  "apps/api/src/modules/reminders/reminders-editable-report/reminders-queue-payload.ts",
  "packages/shared/src/schemas/admin/report-admin/report-admin.schema.ts",
];

/** Helpers in test folders, where the repository did not check the length before. */
const LONG_TEST_HELPER_FILES = [
  "apps/api/src/modules/admin/tests/focused-admin-harness.ts",
  "e2e/lead-form/tests/lifecycle/reopen-actions.ts",
  "e2e/lead-form/tests/lifecycle/submission-review.ts",
];

/** Functions with more than 3 parameters. */
const MANY_PARAMETER_FILES = [
  "apps/api/src/infrastructure/bullmq/email-reminder/email-reminder.processor.ts",
  "apps/api/src/infrastructure/bullmq/pdf-export/pdf-export.processor.ts",
  "apps/api/src/infrastructure/bullmq/pdf-export/raw-bullmq-processor.ts",
  "apps/api/src/infrastructure/health/health.controller.ts",
  "apps/api/src/modules/ai-provider/application/ai-provider/ai-provider.service.ts",
  "apps/api/src/modules/ai-provider/infrastructure/ai-provider-test.processor.ts",
  "apps/api/src/modules/auth/saml/user-session.ts",
  "apps/api/src/modules/pdf-export/pdf-export-2/pdf-export.service.ts",
  "apps/api/src/modules/period/application/period.service.ts",
  "apps/api/src/modules/period/infrastructure/auto-publisher.scheduler.test.ts",
  "apps/api/src/modules/period/infrastructure/auto-publisher.scheduler.ts",
  "apps/api/src/modules/period/infrastructure/period-creator.scheduler.ts",
  "apps/api/src/modules/reminders/reminders-2/reminders.scheduler.ts",
  REMINDERS_SERVICE,
  "apps/api/src/modules/reminders/reminders-bullmq-enqueuer.adapter.ts",
  "apps/api/src/modules/reminders/reminders-editable-report/reminders-enqueue.ts",
  "apps/api/src/modules/reminders/reminders-editable-report/reminders-execution.prisma-query.ts",
  "apps/api/src/modules/reminders/reminders-queue-payload/reminders-scope.prisma-query.ts",
  "apps/api/src/modules/reminders/reminders-queue-payload/reminders-scope.service.ts",
  "apps/api/src/modules/reminders/reminders/reminders.ports.ts",
  "apps/api/src/modules/search/application/ai-runtime.resolver.ts",
  "apps/api/src/modules/search/application/report-assistant-2/report-assistant.service.ts",
  "apps/api/src/modules/search/application/report-assistant-2/semantic-preparation.coordinator.ts",
  "apps/api/src/modules/search/infrastructure/semantic-embedding/semantic-index.processor.ts",
  "e2e/lead-form/browser.ts",
  "e2e/lead-form/helpers.ts",
  "packages/shared/src/organization/organization-time.ts",
];

/** Functions above cognitive complexity 5. */
const COMPLEX_FUNCTION_FILES = [
  REMINDERS_SERVICE,
  "apps/api/src/modules/reminders/reminders-queue-payload/reminders-reaper.scheduler.ts",
  "packages/shared/src/schemas/admin/report-admin/report-admin.schema.ts",
  "packages/ui/src/components/ui/button.tsx",
];

/** A test fixture that builds many variants of one screen in one function. */
const BRANCHING_FIXTURE_FILES = [
  "apps/web/src/features/report-pages/ui/lead/shell/tests/lead-status-overview.fixtures.tsx",
];

/** Test support with literal sample values. */
export const LITERAL_NUMBER_FILES = [
  "apps/api/src/infrastructure/bullmq/email-reminder.processor.fixtures.ts",
  "apps/api/src/modules/ai-provider/application/ai-provider/ai-provider.service.fixtures.ts",
  "apps/api/src/modules/ai-provider/infrastructure/ai-provider-test.processor.fixtures.ts",
  "apps/api/src/modules/analytics/analytics.scope.integration.fixtures.ts",
  "apps/api/src/modules/auth/session-renewal/session-renewal.fixtures.ts",
  "apps/api/src/modules/pdf-export/pdf-export.download-handler.fixtures.ts",
  "apps/api/src/modules/report-sections/application/tests/lead-form-contract-harness.ts",
  "apps/api/src/modules/report-sections/infrastructure/item-outcome-source-freshness/item-outcome.integration.fixtures.ts",
  "apps/api/src/modules/report-sections/infrastructure/tests/report-sections-prisma-harness.ts",
  "apps/api/src/test-utils/mailpit.ts",
  "apps/api/src/test-utils/observed-transaction.ts",
  "e2e/lead-form/incomplete-record-drafts/navigation.deck.fixtures.ts",
  "e2e/lead-form/incomplete-record-drafts/navigation.fixtures.ts",
  "e2e/lead-form/incomplete-record-drafts/overview.editing.fixtures.ts",
  "e2e/lead-form/overview/overview.fixtures.ts",
  "scripts/gates/operations/backup-loop.fixtures.ts",
  "scripts/gates/operations/tester-kit-dogfood/tester-kit-stand.fixtures.ts",
  "scripts/gates/operations/tester-kit-dogfood/tester-kit-start.fixtures.ts",
  "scripts/ui-crawl/browser.fixture.ts",
];

/** Test support with repeated sample strings. */
const REPEATED_STRING_FILES = ["apps/api/src/modules/admin/tests/focused-admin-harness.ts"];

/** Value imports that carry only types. */
const INLINE_TYPE_IMPORT_FILES = [
  "packages/ui/src/components/ui/dialog-focus.ts",
  "packages/ui/src/components/ui/dialog.tsx",
];

/** Tools load these configs and entry points by the default export. */
export const DEFAULT_EXPORT_FILES = [
  "apps/api/vitest.config.ts",
  "apps/api/vitest.coverage.config.ts",
  "apps/api/vitest.integration.config.ts",
  "apps/api/vitest.mutation.config.ts",
  "commitlint.config.ts",
  "deploy/tester-kit/load/read-pages.ts",
  "packages/shared/vitest.mutation.config.ts",
  "prisma.config.ts",
  "prisma/migration.config.ts",
  "vitest.base.config.ts",
  "vitest.prisma.config.ts",
];

/** Event handlers written as arrow shorthands. */
const SHORTHAND_HANDLER_FILES = [
  "packages/ui/src/components/ui/dialog.tsx",
  "packages/ui/src/components/ui/sheet/segmented-choice.tsx",
];

const PREVIOUS_FUNCTION_LINES = 80;
const PREVIOUS_COMPLEXITY = 10;

export const budgetConfig: Linter.Config[] = [
  {
    files: LONG_FUNCTION_FILES,
    rules: {
      "max-lines-per-function": [
        "error",
        { max: PREVIOUS_FUNCTION_LINES, skipBlankLines: true, skipComments: true },
      ],
    },
  },
  { files: LONG_TEST_HELPER_FILES, rules: { "max-lines-per-function": "off" } },
  // weeklyreport/max-params stays on here: no limit for a NestJS injection constructor, 4 for the rest.
  { files: MANY_PARAMETER_FILES, rules: { "max-params": "off" } },
  {
    files: COMPLEX_FUNCTION_FILES,
    rules: { "sonarjs/cognitive-complexity": ["error", PREVIOUS_COMPLEXITY] },
  },
  { files: BRANCHING_FIXTURE_FILES, rules: { complexity: "off" } },
  // The standard leaves both literal rules out of an exempt file; repeated strings stay checked.
  { files: LITERAL_NUMBER_FILES, rules: { "sonarjs/no-duplicate-string": "error" } },
  { files: REPEATED_STRING_FILES, rules: { "sonarjs/no-duplicate-string": "off" } },
  {
    files: SHORTHAND_HANDLER_FILES,
    rules: {
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
    },
  },
  {
    files: INLINE_TYPE_IMPORT_FILES,
    rules: { "@typescript-eslint/consistent-type-imports": "off" },
  },
];
