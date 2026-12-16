# GitHub Actions checks coverage and the supply chain

**Status:** accepted
**Date:** 2026-11-24
**Superseded-by:** None

## Context

[ADR 0025](0025-github-actions-runs-checks.md) brought the standard checks to
GitHub. Vitest coverage and several supply-chain checks still required a local
run. The [repository quality specification](../../openspec/specs/repository-quality/spec.md)
defines the checks that public contributors should see on GitHub.

## Decision

CI runs three independent jobs. The checks job preserves the format, lint,
typecheck, and test commands. Coverage uses disposable PostgreSQL with pgvector,
Redis DB 15, and Mailpit on a GitHub-hosted runner. It applies the guarded reset
and an explicit seed before running the existing API and web coverage command.
The job uploads LCOV and JSON summaries.

The supply-chain job validates OpenSpec, runs the existing Gitleaks scan with
full reachable Git history, and audits dependencies. CodeQL and OpenSSF
Scorecard use separate workflows with scoped publishing permissions.

## Alternatives

Unit-only API coverage would skip integration tests of persistence, queues, and
mail. Running the existing combined coverage suite keeps the configured
coverage scope and thresholds.

## Consequences

Coverage depends on the service images listed in
[the workflow](../../.github/workflows/ci.yml) and the matching local versions
in [the development manifest](../../deploy/local-dev/deps.yaml). Pre-push keeps
its existing checks. Production builds, mutation testing, and browser E2E
remain on-demand commands. GitLab remains an optional deployment route.

[ADR 0027](0027-github-actions-builds-production-artifacts-without-publishing.md)
later moved the production build into CI and counts the browser E2E job.

**2026-12-17:** Branch pushes now run a changed-scope fast set through
`pnpm check:push`: Prettier on changed files, cached ESLint on changed script
files with the existing single-thread `--concurrency off` resource policy,
Stylelint on changed stylesheets, typecheck and tests for affected workspace
packages and their dependents, a secret scan of commits new since `origin/main`,
and dependency-cruiser boundaries. Up to four independent steps run in parallel;
tests run after the read-only checks because test fixtures write temporary
source probes. A branch push falls back to the full set and prints the reason
when it changes a lockfile, configuration, database schema, or check definition,
when `origin/main` is unavailable, or when a path is outside the workspace
packages.

The full set keeps the previous `check:push` composition and is available as
`pnpm check:full`. Pushes to `main`, the pre-merge run on an assembled batch, and
the manual GitHub Actions dispatch keep the complete set: format, lint, layers,
copies, typecheck, tests, OpenSpec validation, dependency audit and the full
secret history scan. Prisma client generation is cached by its schema inputs in
Turbo, and ESLint uses a local cache. GitHub Actions still starts only by manual
dispatch; it does not run on push or schedule.

**2026-12-16:** The workflows `ci.yml`, `codeql.yml` and `scorecard.yml` now run only on manual dispatch (`workflow_dispatch`); pull requests, pushes to `main` and schedules no longer start them. The `pr-title.yml` workflow still runs on pull requests.
