## ADDED Requirements

### Requirement: GitHub Actions gives every pull request a light check

A workflow SHALL run on pull requests and on manual dispatch. It SHALL check
formatting, file naming, folder structure, Node.js consistency, repository
cleanliness, OpenSpec validity, the quick tests and the type checking of every
project, and SHALL install dependencies from the lock file. It SHALL hold
read-only repository permissions, SHALL pin every external action by full commit
SHA and SHALL NOT start databases, browsers or container builds.

#### Scenario: A contributor opens a pull request

- **WHEN** a pull request is opened or updated
- **THEN** the format, naming, structure and quick-test job and the type-checking job run
- **AND** a failure in either job fails the check on the pull request

#### Scenario: A newer run replaces an older one

- **WHEN** a pull request branch receives a new commit while the previous run is still going
- **THEN** the previous run is cancelled

### Requirement: Dependabot proposes weekly dependency updates

The repository SHALL configure Dependabot version updates for workflow actions
and npm packages on a weekly schedule. Minor and patch updates SHALL arrive in
one grouped pull request per ecosystem. Packages that must stay on their current
line SHALL be ignored.

#### Scenario: A held-back package publishes a release

- **WHEN** a release of an ignored package is published
- **THEN** Dependabot opens no pull request for it
