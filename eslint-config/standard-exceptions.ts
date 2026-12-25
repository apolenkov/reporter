// Exceptions the shared standard lets a repository add in its own layers. These
// exceptions stay: a framework requires the pattern, so the files are not debt that a
// refactor removes. The block is applied after standardConfig, because the standard
// replaces weaker layers.
import type { Linter } from "eslint";

export const standardExceptionsConfig: Linter.Config[] = [
  {
    // React calls getDerivedStateFromError and componentDidCatch only on a class component,
    // and the shared boundary logs the componentStack: catchError from next/error does not
    // pass it, and ErrorBoundary from @sentry/nextjs passes it but also sends the error to
    // the error service by itself.
    // An inline disable cannot say this at the site: noInlineConfig forbids it repo-wide.
    files: ["apps/web/src/shared/ui/auth-runtime/error-boundary.tsx"],
    rules: {
      "functional/no-classes": "off",
      "functional/no-this-expressions": "off",
    },
  },
];
