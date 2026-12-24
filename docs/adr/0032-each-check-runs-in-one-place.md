# Each check runs in one place

**Status:** accepted
**Date:** 2026-12-22
**Superseded-by:** None

## Context

The pre-push hook ran the full set for most branches (a changed OpenSpec file was enough), and `ci.yml` then ran
the same format, lint, type and test checks again. Both cost tens of minutes for one result.

## Decision

- Whatever runs on the workstation runs there, once. `pnpm check:push` runs before every push and stays under a minute
  (owner decision 2026-12-24; before that it also ran every static check and tests, about 9 minutes). It checks the
  author, committer and co-author addresses of the new commits first, then scans those commits for secrets and runs the
  format check and linters on the changed files. The commit-msg hook already rejects an unlisted co-author.
- Without `origin/main` the changed files are unknown, and the push runs the full set.
- The full set is `pnpm check:full` on the workstation, once per wave before the merge: all static checks, types, all
  tests, the build, the history scan and the dependency audit.
- The same full run covers the changed API integration tests and the browser scenarios of the changed screens
  ([commands](../operations.md#full-run-before-a-merge)). It aims at 10 minutes (owner decision 2026-12-24; before that
  it held everything of the next point and took almost 3 hours).
- The rest of what needs Docker or a database runs before a release, on the commit of the release: all integration
  tests with races and the coverage thresholds, every browser scenario, the PDF export, the release images and the
  speed check, with disposable containers ([commands](../operations.md#full-run-before-a-release)).
- GitHub checks are not started (owner decision 2026-12-22). `ci.yml` stays as a manual backup.
- A merge needs the full run on the head commit. A release needs the run before a release as well.

## Consequences

A pull request shows no GitHub check result; the evidence is the recorded full run. A push runs no types and no tests; a
break of them shows in the full run.
A break that only the longer run sees can reach `main`, but not a release: it is fixed in `main` before the images are published.
`pr-checks.yml` repeated the workstation checks and is deleted. This replaces the `pnpm build` step of the CI job in ADR 0027.
