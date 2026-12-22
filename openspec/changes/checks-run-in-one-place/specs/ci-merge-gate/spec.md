## ADDED Requirements

### Requirement: Each check runs in one place

A push SHALL run the static checks, a secret scan of the new commits and the tests of what the change reaches. The
full run, including what needs Docker or a database, SHALL happen on the workstation before a merge. GitHub CI is a
manual backup. A merge SHALL require the full run on the head commit.

#### Scenario: A branch changes a specification and one web file

- **WHEN** the branch is pushed
- **THEN** the static checks and the related web tests run
- **AND** the whole test suite and the build do not

#### Scenario: A wave is ready to merge

- **WHEN** the assembled commit is proposed for `main`
- **THEN** a recorded full run on the workstation exists for it
