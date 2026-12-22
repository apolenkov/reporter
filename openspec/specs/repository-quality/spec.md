# repository-quality Specification

## Purpose

Define the checks, security workflows, contributor guidance and documentation that the WeeklyReport repository publishes on GitHub.

## Requirements

### Requirement: GitHub Actions runs the repository quality gates

CI SHALL preserve the existing format, lint, typecheck, and test checks.
Independent jobs SHALL enforce the configured API and web coverage thresholds,
upload the coverage reports, validate OpenSpec, scan the checked-out tree and
reachable Git history for secrets, and audit dependencies.
The history scan SHALL traverse all parents and include each merge's diff
against its first parent.

#### Scenario: CI verifies a commit

- **WHEN** the maintainer dispatches CI manually (`workflow_dispatch`)
- **THEN** checks, coverage, and supply-chain jobs run independently
- **AND** a coverage threshold failure or a supply-chain finding fails its job
- **AND** the coverage job requires all four reports listed for upload to be nonempty

### Requirement: GitHub Actions runs security analysis

The repository SHALL run CodeQL for JavaScript and TypeScript with the
security-and-quality suite and SHALL publish OpenSSF Scorecard results.
External actions SHALL be pinned by full commit SHA with a version comment.
The workflows SHALL grant write permissions only to jobs that publish results.

#### Scenario: GitHub starts the manual security scans

- **WHEN** the maintainer dispatches the CodeQL and Scorecard workflows manually
- **THEN** CodeQL analyzes the repository and Scorecard publishes the repository assessment

### Requirement: Community files describe GitHub contribution and disclosure

The repository SHALL provide a default code owner, issue and pull request
templates, and a security policy. The issue chooser and security policy SHALL
direct vulnerability reports to GitHub private vulnerability reporting.

#### Scenario: A contributor opens the issue chooser

- **WHEN** a contributor visits the issue chooser
- **THEN** they can use a bug or feature template or follow the private security reporting link
- **AND** `GET /repos/apolenkov/reporter/private-vulnerability-reporting`
  returns `enabled: true`

### Requirement: The README reflects the repository in English and Russian

`README.md` SHALL be written in English and `README.ru.md` SHALL carry the same
content in Russian; each file SHALL link to the other. Both SHALL retain the hero
and the existing quick-start commands, describe the package boundaries, show the
report lifecycle fields as a scheme, and show where the quality checks are
configured to run. They SHALL link the contribution, security, documentation, and
license files, and SHALL describe how the project is built using only records in
the repository. The demo recording SHALL be linked from a release of this
repository and SHALL NOT be stored in the tree.

#### Scenario: A reader checks coverage and setup

- **WHEN** a reader uses the README to find the coverage floors and local setup
- **THEN** the floors match the Vitest configuration and the quick-start block is preserved

#### Scenario: A reader switches language

- **WHEN** a reader opens `README.md` or `README.ru.md`
- **THEN** the file links to the other language and shows the same quick-start block

#### Scenario: A reader opens the demo

- **WHEN** a reader follows the demo link in either README
- **THEN** the link resolves to an asset of a release of this repository

### Requirement: Repository images have traceable sources

The README SHALL link an architecture diagram, a quality-gate diagram, and at
least two images from actual CLI output. Each new image SHALL have descriptive
alt text and a caption with the producing command. Each PNG SHALL be smaller
than 500 KB.

#### Scenario: A reader inspects the diagrams and CLI evidence

- **WHEN** a reader opens the README images
- **THEN** the diagrams reflect the current source and workflows
- **AND** the CLI images show captured output from commands run for this change

### Requirement: CI exports a PDF through the real renderer

A browser-e2e shard SHALL request the PDF export of a published report from the
running application, with a Gotenberg service pinned to the same digest as local
development, and SHALL fail unless the downloaded file is a PDF whose extracted
text contains a line of that report and its report ID.

#### Scenario: The renderer works

- **WHEN** the export job completes and the downloaded text contains the report line and ID
- **THEN** the step succeeds

#### Scenario: No document is produced

- **WHEN** the renderer is unreachable or the export job fails
- **THEN** the step fails and the manual CI run is red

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

### Requirement: GitHub Actions offers a light check for a pull request

A light workflow SHALL start only on manual dispatch. It SHALL check
formatting, file naming, folder structure, Node.js consistency, repository
cleanliness, OpenSpec validity, the quick tests and the type checking of every
project, and SHALL install dependencies from the lock file. It SHALL hold
read-only repository permissions, SHALL pin every external action by full commit
SHA and SHALL NOT start databases, browsers or container builds.

#### Scenario: A maintainer starts the light check

- **WHEN** the workflow is dispatched for the branch of a pull request
- **THEN** the format, naming, structure and quick-test job and the type-checking job run
- **AND** a failure in either job fails the run

#### Scenario: A pull request is opened or updated

- **WHEN** a pull request is opened or receives a new commit
- **THEN** no workflow of the repository starts by itself

#### Scenario: A newer run replaces an older one

- **WHEN** the workflow is dispatched again for a branch while its previous run is still going
- **THEN** the previous run is cancelled

### Requirement: Dependabot proposes weekly dependency updates

The repository SHALL configure Dependabot version updates for workflow actions,
container images and npm packages on a weekly schedule. Minor and patch updates SHALL arrive in
one grouped pull request per ecosystem. Packages that must stay on their current
line SHALL be ignored.

#### Scenario: A held-back package publishes a release

- **WHEN** a release of an ignored package is published
- **THEN** Dependabot opens no pull request for it
