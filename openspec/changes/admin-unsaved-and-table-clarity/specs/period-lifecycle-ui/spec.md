## ADDED Requirements

### Requirement: Admin period loads use shared loading and error states

The active periods list and the expanded archive list MUST show the shared
admin loading skeleton while their first data loads. When the active read or
the archive read fails before any rows are available, the section MUST show the
shared error block with a working Retry action that requests the failed read
again. A loaded archive that only fails to fetch its next page MUST keep its
rows and the existing page-failure notice.

#### Scenario: Active periods are loading

- **WHEN** the active periods read has not settled
- **THEN** the active section renders the shared table skeleton
- **AND** the skeleton is announced as a busy status

#### Scenario: Active periods fail to load

- **WHEN** the active periods read fails with no rows loaded
- **THEN** the active section renders the shared error block with a Retry action

#### Scenario: Active periods retry

- **GIVEN** the shared error block is shown for the active read
- **WHEN** the admin activates Retry
- **THEN** the active periods read is requested again

#### Scenario: The archive fails its first read

- **WHEN** the admin opens the archive and its read fails with no loaded pages
- **THEN** the archive renders the shared error block with a Retry action
- **AND** activating Retry requests the archive read again
