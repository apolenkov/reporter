// Exceptions the shared standard lets a repository add in its own layers. These
// exceptions stay: a framework requires the pattern, so the files are not debt that a
// refactor removes. The block is applied after standardConfig, because the standard
// replaces weaker layers.
import type { Linter } from "eslint";

export const standardExceptionsConfig: Linter.Config[] = [
  {
    // React calls getDerivedStateFromError and componentDidCatch only on a class
    // component, so an error boundary is a class by the framework's rule; two tests
    // wrap their render in such a boundary to watch the failure path. An inline
    // disable cannot say this at the site: noInlineConfig forbids it repo-wide.
    files: [
      "apps/web/src/app/global-error.test.tsx",
      "apps/web/src/i18n/dictionaries/admin-texts.test.tsx",
      "apps/web/src/shared/ui/auth-runtime/error-boundary.tsx",
    ],
    rules: {
      "functional/no-classes": "off",
      "functional/no-this-expressions": "off",
    },
  },
];
