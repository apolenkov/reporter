## ADDED Requirements

### Requirement: Full run reports ordered parts

The full run before a merge MUST run its checks as ordered named parts: every
check that measures seconds runs first, then the slow type and lint checks, then
the tests without the web package, the web tests, then the build. Each part MUST print its name and elapsed time, a
failed part MUST stop the parts after it, and no part may exceed 15 minutes. The
full set MUST keep every check it had before the parts, and the run MUST accept
one part selected by name. A push MUST run only the commit identity check, the secret scan of the new
commits, and the format and linters of the changed files.

#### Scenario: A seconds-long check fails

- **WHEN** a structure or an unused-export check fails in the first part
- **THEN** the run ends with that part named as failed before the slow parts start
- **AND** the later parts do not run

#### Scenario: One part is rerun alone

- **WHEN** a reader reruns a single part by its name
- **THEN** exactly the checks of that part run, the same ones the full run uses

#### Scenario: A push runs the short set

- **WHEN** a branch is pushed
- **THEN** the push runs exactly the commit identity check, the commit secret scan, format and
  linters of the changed files, and prints no part lines
