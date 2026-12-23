## ADDED Requirements

### Requirement: Submit confirmation prioritizes setting unset statuses

When product, activity or own stage statuses are unset at submission, the submit confirmation MUST
present "Set statuses first" at least as prominently as the promotion confirmation, MUST place initial
focus on it, and MUST name everything that would be promoted to On Track. The dialog MUST NOT describe
a silent green status.

#### Scenario: Products have no status

- **WHEN** the lead opens submit confirmation and one or more products have no status
- **THEN** the list names each product that would be marked On Track
- **AND** "Set statuses first" is at least as prominent as the promotion confirmation
- **AND** initial focus is on "Set statuses first"

#### Scenario: Only activities have no status

- **WHEN** the lead opens submit confirmation and only activities have no status
- **THEN** the list names each activity that would be marked On Track
- **AND** "Set statuses first" is at least as prominent as the promotion confirmation
- **AND** initial focus is on "Set statuses first"

#### Scenario: Only own stages have no status

- **WHEN** all product and activity statuses are set and only own stages are unset
- **THEN** the list names each stage that would be marked On Track
- **AND** "Set statuses first" is at least as prominent as the promotion confirmation
- **AND** initial focus is on "Set statuses first"
- **AND** activating it opens the status editor that holds the stages
