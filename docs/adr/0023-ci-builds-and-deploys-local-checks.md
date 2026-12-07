# CI builds and deploys; checks run locally

**Status:** accepted by owner
**Date:** 2026-10-21
**Superseded-by:** [ADR 0025](0025-github-actions-runs-checks.md) (CI scope on GitHub; `.gitlab-ci.yml` stays for GitLab-hosted deployment)

The owner decided on 2026-10-20 that CI serves only builds and deployment,
and confirmed the WeeklyReport change on 2026-10-21. Shared GitLab capacity
must not be spent on verification lanes. This supersedes ADR 0022 for CI
scope: lint, tests, audit and secret scanning move to local pre-push; coverage,
mutation and database checks remain explicit local commands. Image production
and manual deployment remain unchanged. Hook skips are not passing evidence.
See [the job destination table](../gitlab-ci.md) and
[the resulting CI contract](../../openspec/specs/ci-merge-gate/spec.md) (OpenSpec change `light-build-only-ci`, archived in commit 3e4f72974).
