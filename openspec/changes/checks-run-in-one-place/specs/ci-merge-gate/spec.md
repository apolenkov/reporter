## ADDED Requirements

### Requirement: Each check runs in one place

A push SHALL run the static checks, a secret scan of the new commits and the tests of what the change reaches. The
full set SHALL run on the workstation before a merge, and GitHub CI SHALL run only what needs Docker or a database.
A merge SHALL require both on the head commit. This supersedes the push-selection text of the GitLab CI requirement.

#### Scenario: A branch changes a specification and one web file

- **WHEN** the branch is pushed
- **THEN** the static checks and the related web tests run
- **AND** the whole test suite and the build do not

#### Scenario: A wave is ready to merge

- **WHEN** the assembled commit is proposed for `main`
- **THEN** a `check:full` run on the workstation and a green `ci.yml` run exist for it
