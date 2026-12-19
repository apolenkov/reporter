## MODIFIED Requirements

### Requirement: GitHub Actions runs security analysis

The repository SHALL run CodeQL for JavaScript and TypeScript with the
security-and-quality suite and SHALL publish OpenSSF Scorecard results.
CodeQL SHALL start on every push to the default branch and on manual dispatch
only; pull requests and schedules SHALL NOT start it. Scorecard SHALL keep its
manual start. External actions SHALL be pinned by full commit SHA with a
version comment. The workflows SHALL grant write permissions only to jobs that
publish results.

#### Scenario: A change reaches the default branch

- **WHEN** a commit is pushed to the default branch
- **THEN** CodeQL analyzes that commit and code scanning keeps a current result for the branch

#### Scenario: A pull request does not start the heavy analysis

- **WHEN** a pull request is opened or updated
- **THEN** CodeQL does not run

#### Scenario: GitHub starts the manual security scans

- **WHEN** the maintainer dispatches the CodeQL and Scorecard workflows manually
- **THEN** CodeQL analyzes the repository and Scorecard publishes the repository assessment
