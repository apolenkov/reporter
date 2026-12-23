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
- The same full run covers what needs Docker or a database: the API integration tests with races and the coverage
  thresholds, the browser scenarios with the PDF export and the release images, with disposable containers
  ([commands](../operations.md#full-run-before-a-merge)).
- GitHub checks are not started (owner decision 2026-12-22). `ci.yml` stays as a manual backup.
- A merge needs the full run on the head commit.

## Consequences

A pull request shows no GitHub check result; the evidence is the recorded full run. A change to a shared root file runs no package tests on push; the full run covers it.
`pr-checks.yml` repeated the workstation checks and is deleted. This replaces ADR 0031, and the `pnpm build` step of the CI job in ADR 0027.
