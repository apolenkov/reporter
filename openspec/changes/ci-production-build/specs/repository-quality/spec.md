## ADDED Requirements

### Requirement: GitHub Actions builds the production artifacts without publishing them

A production-build job SHALL compile every workspace with `pnpm build`, using
the public web build arguments from `deploy/images/web-public.env`, and SHALL
build the four release images (`api`, `migrate`, `web`, `backup`) with
`pnpm images:build --no-push`. The job SHALL NOT publish an image or receive
a registry credential.

#### Scenario: A change breaks the production build

- **WHEN** a change makes `pnpm build` or a release Dockerfile fail
- **THEN** the production-build job fails
- **AND** no image leaves the runner

#### Scenario: The production build runs next to the other jobs

- **WHEN** the maintainer dispatches CI manually (`workflow_dispatch`)
- **THEN** the production-build job runs independently of the checks, coverage, browser-e2e, and supply-chain jobs

### Requirement: GitHub Actions runs the browser acceptance suite in shards

A browser-e2e job SHALL run the browser acceptance suite in four parallel
shards, each with its own databases, and SHALL upload the application logs of
every shard.

#### Scenario: A shard fails

- **WHEN** one browser-e2e shard fails
- **THEN** the other shards still finish and their results stay visible
