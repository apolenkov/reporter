## ADDED Requirements

### Requirement: GitHub Actions builds the production artifacts without publishing them

A production-build job SHALL compile every workspace with `pnpm build`, using
the public web build arguments from `deploy/images/web-public.env`, and SHALL
build the four release images (`api`, `migrate`, `web`, `backup`) with
`pnpm images:build --no-push`. The job SHALL NOT publish an image or receive
a registry credential.

#### Scenario: A pull request breaks the production build

- **WHEN** a pull request makes `pnpm build` or a release Dockerfile fail
- **THEN** the production-build job fails
- **AND** no image leaves the runner

#### Scenario: The production build runs next to the other jobs

- **WHEN** CI runs for a pull request or a push to main
- **THEN** the production-build job runs independently of the checks, coverage, browser-e2e, and supply-chain jobs

### Requirement: GitHub Actions runs the browser acceptance suite in shards

A browser-e2e job SHALL run the browser acceptance suite in four parallel
shards, each with its own databases, and SHALL upload the application logs of
every shard.

#### Scenario: A shard fails

- **WHEN** one browser-e2e shard fails
- **THEN** the other shards still finish and their results stay visible

### Requirement: Pull request titles follow Conventional Commits

For a pull request, the checks job SHALL fail when the title does not follow
the Conventional Commits rules that commitlint enforces for commits.

#### Scenario: A pull request title is not a Conventional Commit

- **WHEN** a pull request title does not follow Conventional Commits
- **THEN** the checks job fails
