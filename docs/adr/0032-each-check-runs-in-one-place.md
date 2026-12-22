# Each check runs in one place

**Status:** accepted
**Date:** 2026-12-22
**Superseded-by:** None

## Context

The pre-push hook ran the full set for most branches (a changed OpenSpec file was enough), and `ci.yml` then ran
the same format, lint, type and test checks again. Both cost tens of minutes for one result.

## Decision

- Whatever runs on the workstation runs there, once. `pnpm check:push` runs before every push: the static checks, a
  secret scan of the new commits and the tests of what the change reaches.
- The full set is `pnpm check:full` on the workstation, once per wave before the merge: all tests, the build, the
  history scan and the dependency audit.
- `ci.yml` keeps what needs Docker or a database: coverage with the API integration tests, the browser suite with
  the PDF export, and the release images.
- A merge needs both on the head commit.

## Consequences

A pull request no longer shows a GitHub result for format, lint, types or unit tests; the evidence is the recorded
`check:full` run. A change to a shared root file runs no package tests on push; the full run covers it.
`pr-checks.yml` stays manual and is not part of the merge gate. This replaces the "full set runs through CI" part of
ADR 0031 and the `pnpm build` step of the CI job in ADR 0027.
