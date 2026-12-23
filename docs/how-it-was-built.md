# How this project is built

Coding agents work in the
repository under the rules in [AGENTS.md](../AGENTS.md) and
[docs/agent-rules.md](agent-rules.md). The [review rules](../REVIEW.md) ask for
a review in a fresh context, and for a model from a different family when a
model wrote the change.

What the repository records, at commit `413df32` (2026-12-06):

- 5,221 commits since 2026-04-06. Nine carry a Claude or Codex co-author
  trailer, the first dated 2026-11-30. Twelve merge commits from April 2026
  merge branches named `worktree-agent-…`. Most other commits do not name a tool.
- 21 pull requests merged between 2026-11-24 and 2026-12-06, all opened and
  merged from the maintainer's account. One more, #5, was closed unmerged.
- Requirements live in OpenSpec capability specifications. A change is proposed
  under `openspec/changes/` and moves into `openspec/specs/` when it is done.

Decisions are recorded in [docs/adr/](adr/). These set the shape of the
project:

- [ADR 0032](adr/0032-each-check-runs-in-one-place.md) runs each check in one
  place: static checks, tests, audit and secret scan on the workstation. GitHub
  Actions, set up in
  [ADR 0026](adr/0026-github-actions-checks-coverage-and-supply-chain.md), keeps
  coverage, browser scenarios and the production build as a backup started by
  hand; `.gitlab-ci.yml` is only the deployment pipeline for a GitLab-hosted
  installation.
- [ADR 0020](adr/0020-mvp-shares-one-disposable-database.md) makes the MVP
  share one disposable database, which is why destructive scripts guard the
  exact target.
- [ADR 0024](adr/0024-status-graph-lock-stays-one-global-lane-until-traffic-is-measured.md)
  keeps one global lock lane until traffic is measured; no load evidence
  exists yet.
- [ADR 0028](adr/0028-report-lifecycle-is-one-governed-field-set.md) fixes
  the report lifecycle fields described in the [README](../README.md#report-lifecycle).

History before 2026-11-24, when this repository was created, was transferred
from an earlier repository.
