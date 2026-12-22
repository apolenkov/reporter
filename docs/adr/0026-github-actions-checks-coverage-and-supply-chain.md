# GitHub Actions checks coverage and the supply chain

**Status:** accepted
**Date:** 2026-11-24
**Superseded-by:** None

## Context

The repository moved from GitLab to GitHub on 2026-11-19, so there is no shared
runner to protect, and format, lint, typecheck and test run on GitHub.
`.gitlab-ci.yml` and `.gitlab/` remain only as the deployment pipeline for a
GitLab-hosted installation. Vitest coverage and several supply-chain checks still required a local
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

**2026-12-17:** Branch pushes run a changed-scope fast set through
`pnpm check:push` only when the pushed commits match the checked working tree
and every changed path is inside a workspace package's `src/**` or is an
ordinary document. Ordinary documents are a package's own `README.md`, `CHANGELOG.md`,
`CONTRIBUTING.md` and `docs/**/*.md` except documents read by checks and tests
(such as `README.md`, `docs/operations*.md`, `docs/onboarding*.md` and
`docs/gitlab-ci.md`). Changed paths are read with
`git diff --no-renames --name-only -z origin/main...HEAD`, so both sides of a
rename and deleted paths are considered; existence filters only Prettier,
ESLint and Stylelint files. Everything else (package settings, `next.config.ts`,
`postcss.config.json`, `stryker.config.json`, OpenSpec, Prisma, scripts, deploy,
root files and unknown paths) runs the full set and prints the reason.

The hook parses all four fields of every pre-push line. A pushed branch SHA that
differs from `HEAD` rejects the push with
`checked tree is <HEAD>, pushed commit is <SHA>; check out the branch first`,
even when it is one of several refs; tags compare their dereferenced
`^{commit}`. A deletion-only push needs no checks and exits with a message.
Otherwise the fast set runs Prettier on changed files, cached ESLint on changed
script files with the existing single-thread `--concurrency off` resource
policy, Stylelint on changed stylesheets, typecheck for affected packages and
their dependents, secret scanning of commits new since `origin/main`, and
dependency-cruiser boundaries. Packages edited directly run related tests only
with `vitest run --changed origin/main` from the package directory, plus every
test of the package that opens files itself, because imports do not show such a
dependency; dependent packages keep the complete test suite. Up to four independent steps run in
parallel; tests run after the read-only checks because test fixtures write
temporary source probes.

The full set keeps the previous `check:push` composition and is available as
`pnpm check:full`. Pushes to `main`, the pre-merge run on an assembled batch, and
the manual GitHub Actions dispatch keep the complete set: format, lint, layers,
copies, typecheck, tests, OpenSpec validation, dependency audit and the full
secret history scan. Prisma client generation is cached by its schema inputs in
Turbo, and ESLint uses a local cache. GitHub Actions still starts only by manual
dispatch; it does not run on push or schedule.

**2026-12-16:** The workflows `ci.yml`, `codeql.yml` and `scorecard.yml` now run only on manual dispatch (`workflow_dispatch`); pull requests, pushes to `main` and schedules no longer start them. The `pr-title.yml` workflow still runs on pull requests.

**2026-12-19:** [ADR 0031](0031-pull-requests-run-a-light-check.md) adds the light `pr-checks.yml`, which runs on pull requests; the three workflows above keep their manual start.

**2026-12-22:** `pr-checks.yml` starts by hand too; no workflow of this repository starts on a pull request.

**2026-12-22:** [ADR 0032](0032-each-check-runs-in-one-place.md) removes `pr-checks.yml`; `ci.yml` keeps only what needs Docker or a database.
