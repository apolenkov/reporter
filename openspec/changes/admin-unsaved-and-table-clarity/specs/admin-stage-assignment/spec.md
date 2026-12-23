## ADDED Requirements

### Requirement: Stage assignment editor uses shared loading and retry states

While stage assignments, stages or the product group are loading, the stage
assignment editor MUST render the shared admin loading skeleton with its busy
status. When any of those reads fails, the editor MUST render the shared error
block with a Retry action that requests the failed reads again.

#### Scenario: Stage assignments are loading

- **WHEN** any stage-assignment read is still loading
- **THEN** the editor renders the shared skeleton as a busy status
- **AND** no retry action is shown

#### Scenario: Stage assignment read fails

- **WHEN** any stage-assignment read fails
- **THEN** the editor renders the shared error block with a Retry action

#### Scenario: Stage assignment retry

- **GIVEN** the stage assignment error block is shown
- **WHEN** the admin activates Retry
- **THEN** the stage, assignment and product-group reads are requested again
