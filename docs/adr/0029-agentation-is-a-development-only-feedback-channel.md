# Agentation is a development-only feedback channel

**Status:** accepted
**Date:** 2026-12-06
**Superseded-by:** None

## Context

WeeklyReport embeds the Agentation toolbar so that people working on the
product can annotate a page, and an agent can read those annotations through
`agentation-mcp`. The feature reaches into four places: the web app (a widget),
the API (an authenticated adapter), Prisma (the `Agentation*` tables next to
`ProductFeedback`) and the root tooling (the `agentation:mcp` script). A reader
who meets four such tables and two extra packages cannot tell from the layout
whether the product depends on them.

The product does not depend on them. The specs
`authenticated-product-feedback` (requirement "Product rollout MUST fail
closed") and `agentation-integration` (requirement "The Agentation toolbar
MUST be development-only") already say so. This record names the boundary in
one place and ties it to a test.

## Decision

Agentation stays a development tool behind a boundary that fails closed:

- **Packages.** `agentation` is a `devDependency` of `apps/web` and
  `agentation-mcp` is a `devDependency` of the root package. No package
  declares either one as a runtime dependency.
- **Web.** The browser imports `agentation` only in
  `apps/web/src/features/product-feedback/`. `ProductFeedbackWidget` loads it
  with a dynamic import behind a `NODE_ENV === "production"` check that the
  bundler inlines, so a production build drops the import, and the widget
  renders nothing when `NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED` is not `true`.
- **API.** `mountProductFeedback` mounts the ingress only when
  `PRODUCT_FEEDBACK_ENABLED` is `true` and `NODE_ENV` is not `production`.
  `AGENTATION_API_KEY` is optional and is read only on that path.
- **Deployment.** Every place that configures a deployment sets
  `PRODUCT_FEEDBACK_ENABLED` and `NEXT_PUBLIC_PRODUCT_FEEDBACK_ENABLED` to
  `false`: the Helm example values, the tester kit, the web image build
  arguments.
- **Storage.** The `Agentation*` and `ProductFeedback` tables stay in the
  schema. They hold the records of the merged inbox that
  [ADR 0017](0017-product-feedback-dismissal-preserves-evidence.md) keeps
  readable, and the adapter shares the product's session cookie, role scopes and
  Prisma client. With the feature off the tables stay empty.

The test `scripts/gates/operations/agentation-boundary.test.ts` checks the
package declarations, the import locations and the deployment values, and it
runs in `pnpm test:operations`.
After the build, `pnpm check:full` runs `pnpm check:feedback-build` to verify that the production bundles exclude the widget.

## Alternatives

- **Move the feature into its own package or repository.** The adapter reuses
  the product's authentication, role scopes and database client, so a move
  would add a second copy of that wiring and gain no isolation that the checks
  above do not already give.
- **Delete the feature.** It is how annotations from the development contour
  reach the inbox that [docs/onboarding.md](../onboarding.md) describes.
- **Rely on the specs alone.** The specs state the rule, but nothing failed when
  a file broke it.

## Consequences

- A reader finds one record that says what is development-only and where the
  guards are.
- A new import of the package outside the feature directory, a move of either
  package into `dependencies`, or a literal enabling word written next to a flag
  name on one line (`NAME: value` or `NAME=value`) in a tracked file under
  `deploy/`, in either Dockerfile or in `.gitlab-ci.yml` fails
  `pnpm test:operations`. Interpolated values, Kubernetes `name`/`value` pairs
  and files elsewhere are not checked.
- The tables remain in a production database. They are unused there, and
  removing them would be a separate migration that has to decide what happens to
  the stored records.
