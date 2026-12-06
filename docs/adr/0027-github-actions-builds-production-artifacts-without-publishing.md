# GitHub Actions builds the production artifacts without publishing them

**Status:** accepted
**Date:** 2026-12-06
**Superseded-by:** None

## Context

[ADR 0026](0026-github-actions-checks-coverage-and-supply-chain.md) left
production builds as on-demand local commands. A pull request could break
`pnpm build`, `Dockerfile.api` or `Dockerfile.web` and show a green check;
the failure appeared only when someone built the release images. The release
script `pnpm images:build` could not run on a GitHub checkout either, because
it required a `gitlab/main` reference even without a push.

The browser acceptance suite joined the workflow after ADR 0026, so CI already
ran four jobs while the documentation described three.

## Decision

CI runs five independent jobs: `checks`, `coverage`, `browser-e2e`,
`supply-chain` and `production-build`. The new job runs `pnpm build` with the
public web build arguments from `deploy/images/web-public.env`, then
`pnpm images:build --no-push`, so the four release images are built from the
committed Dockerfiles with the arguments a release uses. Nothing is pushed, and
no registry credential reaches the job.

`pnpm images:build --no-push` no longer requires `gitlab/main`. That check
protects what gets published, so a pushing build keeps it. A clean working tree
stays required in both modes.

The `checks` job also verifies that a pull request title follows Conventional
Commits, the rule the local `commit-msg` hook applies to commits.

Mutation testing and PDF export against a real Gotenberg remain outside CI.

## Alternatives

- Run only `pnpm build`: it compiles the workspaces but does not exercise the
  Dockerfiles, the pruned install or the migration image, which are what a
  release ships.
- Call `docker buildx build` from the workflow with its own argument list: it
  would copy the release arguments into a third place.
- Push images from CI: it needs a registry credential and the owner's release
  decision; a build check does not.

## Consequences

Pull requests take longer to go green by the image build time, and the job
needs a runner with Docker, which GitHub-hosted runners provide. A change to the
web build arguments is made in `deploy/images/web-public.env` and reaches the
release and the CI build together. The build is evidence that the images build;
it does not replace the deployment read-back that
[the CI merge gate](../../openspec/specs/ci-merge-gate/spec.md) requires.
