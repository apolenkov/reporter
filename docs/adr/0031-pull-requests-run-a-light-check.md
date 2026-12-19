# Pull requests run a light check

**Status:** accepted
**Date:** 2026-12-19
**Superseded-by:** None

## Context

ADR 0026 and ADR 0027 moved every GitHub Actions workflow to manual dispatch.
That kept the heavy jobs (PostgreSQL, Redis, browsers, container builds) from
running on every push, but a pull request then showed no check at all. A broken
format, file name, type or quick test reached review unnoticed.

## Decision

The workflow `pr-checks.yml` runs on pull requests and by hand. It installs from
the lock file and runs two parallel jobs, each in about two minutes: `static`
(formatting, file naming, folder structure, Node.js consistency, repository
cleanliness, OpenSpec validation, the cleanliness and push-check tests and the
shared package tests) and `typecheck` (`pnpm typecheck`). It holds read-only
permissions and pins every action by full commit SHA. `ci.yml` and
`scorecard.yml` keep their manual start; `codeql.yml` also starts on pushes to
`main` (see [ADR 0026](0026-github-actions-checks-coverage-and-supply-chain.md));
the full set still runs through
`pnpm check:full` and a manual `ci.yml` dispatch before merge.

Dependabot proposes weekly, grouped updates of workflow actions and npm packages.
Packages held back by the rules in `renovate.json` are ignored, so Dependabot
does not propose a release that breaks the pinned toolchain.

## Alternatives

- Run `ci.yml` on every pull request: it needs services, a browser and container
  builds, takes far longer and was moved to manual start for that reason.
- Keep manual dispatch only: a pull request has no visible check.
- Run the ESLint and API test suites in the light workflow: they need several
  minutes and a database, so they stay in the local gate and the manual CI.

## Consequences

Every pull request gets an automatic format, naming, structure, type and
quick-test result. The light workflow does not replace the local `pnpm check:full`
or the manual CI before a merge. Dependabot adds a few weekly pull requests that
a maintainer reviews or closes; the ignore list in `.github/dependabot.yml` and
the rules in `renovate.json` must move together.
