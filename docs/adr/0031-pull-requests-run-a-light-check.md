# A light check for pull requests

**Status:** superseded
**Date:** 2026-12-19
**Superseded-by:** [ADR 0032](0032-each-check-runs-in-one-place.md)

## Context

ADR 0026 and ADR 0027 moved every GitHub Actions workflow to manual dispatch.
That kept the heavy jobs (PostgreSQL, Redis, browsers, container builds) from
running on every push, but a pull request then showed no check at all. A broken
format, file name, type or quick test reached review unnoticed.

## Decision

The workflow `pr-checks.yml` starts by hand on the branch of a pull request. It installs from
the lock file and runs two parallel jobs, each in about two minutes: `static`
(formatting, file naming, folder structure, Node.js consistency, repository
cleanliness, OpenSpec validation, the cleanliness and push-check tests and the
shared package tests) and `typecheck` (`pnpm typecheck`). It holds read-only
permissions and pins every action by full commit SHA. `ci.yml`, `codeql.yml` and
`scorecard.yml` keep their manual start; the full set still runs through
`pnpm check:full` and a manual `ci.yml` dispatch before merge.

Dependabot proposes weekly, grouped updates of workflow actions, container images
and npm packages. Versions that break the pinned toolchain are ignored in
`.github/dependabot.yml`, each with its reason.

## Alternatives

- Run `ci.yml` on every pull request: it needs services, a browser and container
  builds, takes far longer and was moved to manual start for that reason.
- Start on every push to a pull request: the local hooks already run these
  checks before a push, so the run repeats them. This was the first form of the
  decision; it was dropped on 2026-12-22.
- Run the ESLint and API test suites in the light workflow: they need several
  minutes and a database, so they stay in the local gate and the manual CI.

## Consequences

One command gives a branch a format, naming, structure, type and quick-test
result on GitHub; a pull request shows no check until it is started. The light workflow does not replace the local `pnpm check:full`
or the manual CI before a merge. Dependabot adds a few weekly pull requests that
a maintainer reviews or closes.
