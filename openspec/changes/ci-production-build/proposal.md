## Why

GitHub Actions compiles nothing for production. A pull request can break `pnpm build`, `Dockerfile.api` or `Dockerfile.web` and still show a green check; the failure surfaces at release time. The release script `pnpm images:build` also cannot run on a fresh GitHub checkout: it demands a `gitlab/main` reference even when it pushes nothing.

The written description of CI has drifted from the workflow. README, CONTRIBUTING, ADR 0026 and the quality-gates diagram name three jobs; `ci.yml` has had four since the browser acceptance suite was added, and the README table has no row for it.

## What Changes

- Add a `production-build` job: `pnpm build` with the release web arguments from `deploy/images/web-public.env`, then `pnpm images:build --no-push` for the four release images. Nothing is published.
- `pnpm images:build --no-push` stops requiring `gitlab/main`. The lineage check guards what gets published, so it stays for a pushing build; a clean working tree is required in both modes.
- Describe the jobs by name in README, CONTRIBUTING, `docs/` and the quality-gates diagram, and record the decision in ADR 0027.
- Keep test-support files out of the Docker build context: the web image failed to build without this (found by the new job).
- Remove `.gitleaksignore` entries for commits that are not in the history.

## Out of scope

- Pushing images, deployment, mutation testing and PDF export with a real Gotenberg in CI.
- Removing the GitLab pipeline files.
- Changing what a release build contains.

## Impact

`.github/workflows/ci.yml`; `.dockerignore`; `scripts/build-images.ts` and its test; README, CONTRIBUTING, AGENTS.md, `docs/`, `docs/images/quality-gates.*`; ADR 0027; the `repository-quality` and `ci-merge-gate` specifications.
