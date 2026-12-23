import eslintComments from "@eslint-community/eslint-plugin-eslint-comments";
import type { ESLint, Linter } from "eslint";
import functional from "eslint-plugin-functional";

import { DESIGN_CLASS_RESTRICTIONS } from "./rules/design-classes.ts";
import { TEST_CONTOUR_IGNORES } from "./test-contours.ts";

const eslintCommentsPlugin = eslintComments as unknown as ESLint.Plugin;
const functionalPlugin = functional as unknown as ESLint.Plugin;

export const immutabilityConfig: Linter.Config[] = [
  // ── Immutability regime: `let` ban for production source. ──
  // A load-bearing mutable binding — a loop counter, a lazy singleton, a running
  // accumulator a functional rewrite would only obscure — must be rewritten as
  // a const binding; inline suppressions are forbidden by noInlineConfig.
  // Tests, seeds and test scenarios stay imperative and are excluded.
  {
    files: [
      "apps/api/src/**/*.{ts,tsx}",
      "apps/web/src/**/*.{ts,tsx}",
      "packages/report-persistence/src/**/*.{ts,tsx}",
      "packages/shared/src/**/*.{ts,tsx}",
      "packages/ui/src/**/*.{ts,tsx}",
    ],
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
          selector: "ExportDefaultDeclaration",
          message: "Use a named export.",
        },
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
        ...DESIGN_CLASS_RESTRICTIONS,
      ],
    },
  },
  // ── Prop-seam guard for report-pages/ui. ──
  // Components take a declared data slice, never a whole hook's return type, so
  // the seam stays readable and the hook can be refactored independently. Flat
  // config REPLACES rule options, so the `let` ban above is repeated verbatim.
  {
    files: ["apps/web/src/features/report-pages/ui/**/*.{ts,tsx}"],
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
          selector: "TSTypeReference[typeName.name='ReturnType'] TSTypeQuery[exprName.name=/^use/]",
          message:
            "Prop-seam guard: declare the data slice this component needs instead of `ReturnType<typeof useX>`.",
        },
        {
          selector: "ExportDefaultDeclaration",
          message: "Use a named export.",
        },
        {
          selector: "CallExpression[callee.object.name='Reflect'][callee.property.name='apply']",
          message:
            "Do not use Reflect.apply; call the function directly or through a typed helper.",
        },
        ...DESIGN_CLASS_RESTRICTIONS,
      ],
    },
  },
  // `no-param-reassign` is globally `props:false`; the session hydration
  // chokepoint is stricter because mutating a caller-owned UserSession can leak
  // authz scope across the request pipeline.
  {
    files: ["apps/api/src/infrastructure/trpc/trpc-2/trpc.session-hydration.ts"],
    rules: {
      "no-param-reassign": ["error", { props: true }],
    },
  },
  // Functional immutability applies to pure source layers. Infrastructure,
  // UI, Prisma builders and React refs keep their local mutation idioms.
  {
    files: ["apps/api/src/modules/**/domain/**/*.ts", "packages/shared/src/**/*.ts"],
    plugins: { functional: functionalPlugin },
    rules: {
      "functional/immutable-data": "error",
    },
  },
  // Point-free style applies to api modules only. The rule is arity-aware: it
  // does NOT report `xs.map((x) => f(x))` when `f` has a second optional
  // parameter), so a tacit rewrite here cannot leak `map`'s index argument.
  // Scoped deliberately: outside this boundary the rule's suggestion strips the
  // type predicate from `(x): x is string => Boolean(x)`, which breaks narrowing
  // which preserves type predicates outside this scope.
  // `checkMemberExpressions` stays default-off — it would add the `this`-binding
  // hazard of `.map(obj.method)`.
  {
    files: ["apps/api/src/modules/**/*.ts"],
    // Workers must call the latest reassigned processor on each job.
    ignores: [
      "apps/api/src/modules/admin/admin-2/jobs.integration.test.ts",
      "apps/api/src/modules/admin/admin-2/jobs.pdf-retry.fresh-generation-job-carries.integration.test.ts",
    ],
    plugins: { functional: functionalPlugin },
    rules: { "functional/prefer-tacit": "error" },
  },
  // Zone 6 — ui stays domain-free (package-name zone). packages/ui primitives must
  // not import @weeklyreport/shared domain schemas; charts receive finished series
  // as props. Currently 0 violations.
  {
    files: ["packages/ui/**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@weeklyreport/shared", "@weeklyreport/shared/*"],
              message:
                "packages/ui must stay domain-free: no @weeklyreport/shared schemas; shape data in the web slice or api and pass finished series as props (module-import-boundaries).",
            },
          ],
        },
      ],
    },
  },
  // Suppression ban: boundary-zone rules cannot be disabled in source. The
  // config-level allowlist is the single reviewable exception mechanism, and
  // broad disables are rejected as well.
  {
    plugins: { "@eslint-community/eslint-comments": eslintCommentsPlugin },
    rules: {
      "@eslint-community/eslint-comments/no-restricted-disable": [
        "error",
        "import-x/no-restricted-paths",
        "weeklyreport/web-api-runtime",
        "@typescript-eslint/no-restricted-imports",
      ],
    },
  },
];
