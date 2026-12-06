## MODIFIED Requirements

### Requirement: GitHub Actions runs the repository quality gates

CI SHALL preserve the existing format, lint, typecheck, and test checks.
Independent jobs SHALL enforce the configured API and web coverage thresholds,
upload the coverage reports, run the browser acceptance suite in four shards,
validate OpenSpec, scan the checked-out tree and reachable Git history for
secrets, and audit dependencies.
A production-build job SHALL compile every workspace with `pnpm build`, using
the public web build arguments from `deploy/images/web-public.env`, and SHALL
build the four release images (`api`, `migrate`, `web`, `backup`) with
`pnpm images:build --no-push`. It SHALL NOT publish an image.
For a pull request, the checks job SHALL fail when the title does not follow
Conventional Commits.
The history scan SHALL traverse all parents and include each merge's diff
against its first parent.

#### Scenario: CI verifies a pull request

- **WHEN** CI runs for a pull request or a push to main
- **THEN** checks, coverage, browser-e2e, supply-chain, and production-build jobs run independently
- **AND** a coverage threshold failure or a supply-chain finding fails its job
- **AND** the coverage job requires all four reports listed for upload to be nonempty

#### Scenario: A pull request breaks the production build

- **WHEN** a pull request makes `pnpm build` or a release Dockerfile fail
- **THEN** the production-build job fails
- **AND** no image leaves the runner

#### Scenario: A pull request title is not a Conventional Commit

- **WHEN** a pull request title does not follow Conventional Commits
- **THEN** the checks job fails
