import type { ESLint, Linter } from "eslint";
import { globalIgnores } from "eslint/config";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import simpleImportSort from "eslint-plugin-simple-import-sort";
import unicorn from "eslint-plugin-unicorn";
import unusedImports from "eslint-plugin-unused-imports";
import tseslint from "typescript-eslint";

import { maxParamsRule, PARAMETER_LIMIT } from "./max-params.ts";
import { noHardcodedCopyRule, TRANSLATED_UI_SCOPE } from "./no-hardcoded-copy.ts";
import { DESIGN_CLASS_RESTRICTIONS } from "./rules/design-classes.ts";
import { knownCustomPropertiesRule } from "./rules/known-custom-properties.ts";
import { noLocalReturnTypeRule } from "./rules/no-local-return-type.ts";
import { rawDesignValuesRule } from "./rules/raw-design-values.ts";
import { webApiRuntimeRule } from "./rules/web-api-runtime.ts";
import { SCREENS } from "./screens.ts";
import { TEST_CONTOUR_IGNORES } from "./test-contours.ts";

const DEPTH_LIMIT = 3;
const COMPLEXITY_LIMIT = 20;
const reactHooksPlugin = reactHooks as unknown as ESLint.Plugin;

export const coreConfig: Linter.Config[] = [
  globalIgnores([
    "**/node_modules/**",
    "**/dist/**",
    // Any alternate Next dist dir is a build artifact, never lintable source.
    "**/.next*/**",
    // Codex/agent-council runtime artifacts are machine-local tools, not repo
    // source; linting them would make local assistant state a product gate.
    ".agents/**",
    // The handoff reserves this foreign machine-local state from traversal.
    ".abide/**",
    // Git-ignored machine-local trees that carry full repo copies or evidence
    // dumps; linting them OOMs the run on duplicate sources.
    ".devin-artifacts/**",
    ".kilo/**",
    ".claude/worktrees/**",
    ".worktrees/**",
    "**/coverage/**",
    "**/.turbo/**",
    // standards/ is a byte-exact copy of the shared code standard verified by
    // standards:check; its files must not be reformatted to repo-local rules,
    // and they live outside the repository tsconfig projects (project service).
    "standards/**",
  ]),
  // Inline suppressions are forbidden by the workspace standard; any necessary
  // exception belongs in this config with a rationale comment.
  {
    linterOptions: {
      noInlineConfig: true,
      reportUnusedDisableDirectives: "error",
    },
  },
  {
    files: ["**/*.ts", "**/*.tsx"],
    plugins: {
      "@typescript-eslint": tseslint.plugin,
      react,
      "jsx-a11y": jsxA11y,
      "react-hooks": reactHooksPlugin,
      "simple-import-sort": simpleImportSort,
      unicorn,
      "unused-imports": unusedImports,
      weeklyreport: {
        rules: {
          "known-custom-properties": knownCustomPropertiesRule,
          "max-params": maxParamsRule,
          "no-hardcoded-copy": noHardcodedCopyRule,
          "no-local-return-type": noLocalReturnTypeRule,
          "raw-design-values": rawDesignValuesRule,
          "web-api-runtime": webApiRuntimeRule,
        },
      },
    },
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: {
          allowDefaultProject: ["apps/api/*.config.ts", "packages/shared/*.config.ts"],
          maximumDefaultProjectFileMatchCount_THIS_WILL_SLOW_DOWN_LINTING: 32,
        },
      },
    },
    rules: {
      // simple-import-sort: deterministic import/export order (autofixable).
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      // Curated Unicorn rules only. The complete recommended preset conflicts
      // with typed DOM collections, explicit undefined values, and SVG namespaces.
      "unicorn/escape-case": "error",
      // unicorn/number-literal-case is intentionally NOT enabled: it conflicts
      // with Prettier (the formatter of record). The rule wants UPPERCASE hex
      // digits (0x1F) while Prettier lowercases them (0x1f); since the pre-commit
      // hook runs prettier AFTER eslint --fix, every hex literal with a letter
      // digit lands committed-red. Prettier already lowercases the 0x/0b/0o
      // prefix and the `e` exponent, so the rule is redundant apart from the
      // conflicting hex-digit case.
      "unicorn/numeric-separators-style": "error",
      "unicorn/catch-error-name": "error",
      "unicorn/prefer-string-raw": "error",
      "unicorn/prefer-string-replace-all": "error",
      "unicorn/prefer-string-repeat": "error",
      "unicorn/prefer-node-protocol": "error",
      "unicorn/prefer-number-properties": "error",
      "unicorn/consistent-existence-index-check": "error",
      "unicorn/prefer-includes": "error",
      "unicorn/prefer-dom-node-append": "error",
      "unicorn/dom-node-dataset": "error",
      "unicorn/prefer-optional-catch-binding": "error",
      "unicorn/prefer-set-has": "error",
      "unicorn/explicit-length-check": "error",
      "unicorn/no-lonely-if": "error",
      "unicorn/no-unnecessary-nested-ternary": "error",
      "unicorn/no-useless-fallback-in-spread": "error",
      "unicorn/consistent-date-clone": "error",
      "unicorn/no-unnecessary-array-splice-count": "error",
      "unicorn/prefer-type-error": "error",
      "unicorn/require-css-escape": "error",
      // unicorn/filename-case: names are kebab-case; Next.js dynamic route
      // segments (`[reportId]`) are framework-defined params keys.
      "unicorn/filename-case": [
        "error",
        {
          case: "kebabCase",
          ignore: [String.raw`^\[.+\]$`],
        },
      ],
      // Deliberate severity choices:
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": "off", // delegated to unused-imports
      "unused-imports/no-unused-vars": [
        "error",
        {
          ignoreRestSiblings: true,
          // Leading underscore marks intentionally unused vars/args
          varsIgnorePattern: "^_",
          argsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
        },
      ],
      "unused-imports/no-unused-imports": "error",

      // React rules enforced at error.
      "react/jsx-no-useless-fragment": "error",
      "react/no-array-index-key": "error",
      "react/no-danger": "error",

      // jsx-a11y accessibility rules (recommended preset).
      ...jsxA11y.configs.recommended.rules,
      // Keyboard navigation moves focus into labelled groups and regions.
      "jsx-a11y/no-noninteractive-tabindex": ["error", { roles: ["group", "region"] }],
      // Wrapping labels can contain text inside spans, the shared textarea and checkbox.
      "jsx-a11y/label-has-associated-control": [
        "error",
        { depth: 5, controlComponents: ["Checkbox", "GrowingTextarea"] },
      ],
      // Immutability regime (functional/immutable-by-default standard): prefer-const
      // forbids a never-reassigned `let`, no-var bans function-scoped `var`, and
      // no-param-reassign forbids parameter rebinding. The `let` ban itself
      // (no-restricted-syntax, with per-site justified survivors) lives in its own
      // source-scoped block below.
      "@typescript-eslint/ban-ts-comment": [
        "error",
        {
          "ts-ignore": true,
          "ts-nocheck": true,
          "ts-expect-error": true,
          "ts-check": true,
        },
      ],
      "no-warning-comments": ["error", { terms: ["prettier-ignore"], location: "anywhere" }],
      "prefer-const": "error",
      "no-var": "error",
      // Adapter callbacks update framework-owned objects in place.
      "no-param-reassign": ["error", { props: false }],
      "no-continue": "error",
      "no-labels": "error",
      "no-nested-ternary": "error",
      "@typescript-eslint/explicit-module-boundary-types": "error",
      "@typescript-eslint/switch-exhaustiveness-check": "error",
      "@typescript-eslint/naming-convention": [
        "error",
        // Exception: React/Nest-style components and test doubles in this repo
        // use PascalCase function declarations; helper functions stay camelCase.
        { selector: "function", format: ["camelCase", "PascalCase"] },
        { selector: "typeLike", format: ["PascalCase"] },
      ],
      "no-restricted-syntax": [
        "error",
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
      "weeklyreport/no-local-return-type": "error",

      // ESLint core rules
      "prefer-rest-params": "error",
      "prefer-template": "error",
      "no-template-curly-in-string": "error",
      "no-unused-private-class-members": "error",

      // Type-aware rules
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/prefer-optional-chain": "error",

      // Syntactic / proven-noop type-aware rules (safe autofix).
      "@typescript-eslint/dot-notation": "error",
      "@typescript-eslint/consistent-type-definitions": "error",
      "@typescript-eslint/array-type": "error",
      "@typescript-eslint/prefer-regexp-exec": "error",
      "@typescript-eslint/consistent-generic-constructors": "error",
      "@typescript-eslint/no-unnecessary-type-arguments": "error",
      "@typescript-eslint/consistent-indexed-object-style": "error",
      "@typescript-eslint/no-unnecessary-template-expression": "error",
      "@typescript-eslint/no-unnecessary-boolean-literal-compare": "error",
      "@typescript-eslint/no-inferrable-types": "error",
      "@typescript-eslint/no-redundant-type-constituents": "error",
      "@typescript-eslint/no-duplicate-type-constituents": "error",
      "@typescript-eslint/no-unnecessary-type-parameters": "error",
      "@typescript-eslint/prefer-string-starts-ends-with": "error",
      "@typescript-eslint/no-useless-default-assignment": "error",

      // Type-aware rules whose fixes are noop/local, plus return-await, whose
      // fix is a genuine correctness gain (await inside try so the catch
      // observes async rejections).
      "@typescript-eslint/no-unnecessary-type-conversion": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
      "@typescript-eslint/return-await": "error",

      "@typescript-eslint/no-deprecated": "error",

      // Async interface mocks that need no await carry a reasoned per-site disable.
      "@typescript-eslint/require-await": "error",
      "@typescript-eslint/no-empty-function": "error",
      "@typescript-eslint/no-extraneous-class": "error",
      // Promise values must not leak into void or boolean positions.
      "@typescript-eslint/no-misused-promises": "error",
      // Numbers and booleans interpolate safely; unknown, nullish, never, and
      // RegExp values must be narrowed explicitly.
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowBoolean: true,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      "@typescript-eslint/prefer-nullish-coalescing": "error",
      // Tests use vitest/unbound-method so spy assertions retain mock semantics.
      "@typescript-eslint/unbound-method": "error",
      // Unknown values must be narrowed before stringification.
      "@typescript-eslint/no-base-to-string": "error",
      "@typescript-eslint/no-confusing-void-expression": "error",
      // Keep the complete strict any-flow family enabled.
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      // Prefer real narrowing over assertion-based non-null claims.
      "@typescript-eslint/non-nullable-type-assertion-style": "error",
      // RTL element casts may carry a file-level disable where ESLint and the
      // package tsconfig disagree about concrete DOM element properties.
      "@typescript-eslint/no-unnecessary-type-assertion": "error",
      // Use `.at()` where out-of-bounds access is possible so runtime guards are
      // represented honestly in the type. Boundary type gaps need a reasoned
      // per-site disable.
      "@typescript-eslint/no-unnecessary-condition": "error",

      // React hooks (single-owned by ESLint)
      // no-magic-numbers: every non-trivial numeric literal must be a named
      // `const` (enforceConst). The options scope the rule to its signal:
      // -1/0/1/2 are universal idioms; array indexes, enums, readonly class
      // props, type positions and numeric literal types are self-documenting.
      // No autofix exists; lift each literal into a named constant rather than
      // mass-disabling the rule.
      "@typescript-eslint/no-magic-numbers": [
        "error",
        {
          ignore: [-1, 0, 1, 2],
          enforceConst: true,
          ignoreArrayIndexes: true,
          ignoreEnums: true,
          ignoreReadonlyClassProperties: true,
          ignoreTypeIndexes: true,
          ignoreNumericLiteralTypes: true,
        },
      ],

      // Full v7 recommended preset: the classic two rules plus the
      // React-Compiler-powered diagnostics (purity, set-state-in-effect,
      // immutability, refs, …) provided by the stable React Hooks plugin.
      ...reactHooks.configs.recommended.rules,
      "react-hooks/exhaustive-deps": "error",
      // Destructure hooks that bundle refs with data; deliberate render-time ref
      // bridges carry a reasoned per-site disable.
      "react-hooks/refs": "error",
      // Effect-owned external sync and timer choreography require a reasoned
      // per-site disable.
      "react-hooks/set-state-in-effect": "error",

      // Smaller budgets require splitting hundreds of existing functions and modules.
      "max-lines-per-function": ["error", { max: 80, skipBlankLines: true, skipComments: true }],
      "max-params": "off", // weeklyreport/max-params handles Nest injection parameters.
      "weeklyreport/max-params": ["error", PARAMETER_LIMIT],
      "max-depth": ["error", DEPTH_LIMIT],
      "max-lines": ["error", { max: 300, skipBlankLines: true, skipComments: true }],
      complexity: ["error", COMPLEXITY_LIMIT],
    },
  },
  // `prisma/` has no tsconfig of its own, so projectService would parse it under
  // the config-less default project, where `node:*` resolves to `any` and every
  // seed helper trips no-unsafe-*. Use the root typecheck command's Prisma project.
  {
    files: ["prisma/**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ["./tsconfig.prisma.json"],
      },
    },
  },
  // `scripts/` and `tools/` have the same shape as `prisma/`: no tsconfig the
  // project service can discover, so their `node:*` imports would resolve to
  // `any`. Point them at the project that typechecks these entrypoints.
  {
    files: ["scripts/**/*.ts", "tools/**/*.ts", "deploy/**/*.ts"],
    ignores: ["deploy/tester-kit/load/**"],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ["./tsconfig.scripts.json"],
      },
    },
  },
  {
    files: ["deploy/tester-kit/load/**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: false,
        project: ["./tsconfig.k6.json"],
      },
    },
  },
  {
    // In NestJS an empty `@Module` class is correct by design: its decorator
    // carries the metadata. Classes without a decorator still fail.
    files: ["apps/api/**/*.ts"],
    rules: {
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
    },
  },
  {
    files: SCREENS.map((folder) => `${folder}/*.{ts,tsx}`),
    rules: {
      // Empty strings intentionally fall through display-label defaults, while
      // number, boolean, and object defaults remain nullish-only.
      "@typescript-eslint/prefer-nullish-coalescing": [
        "error",
        { ignorePrimitives: { string: true } },
      ],
      // Arrow-shorthand void expressions are idiomatic React handlers;
      // no-misused-promises still rejects Promise-returning handlers.
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
    },
  },
  {
    // UI copy of the whole web application lives only in the ru/en dictionaries.
    files: [...TRANSLATED_UI_SCOPE],
    ignores: [...TEST_CONTOUR_IGNORES],
    rules: {
      "weeklyreport/no-hardcoded-copy": "error",
    },
  },
];
