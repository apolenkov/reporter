## ADDED Requirements

### Requirement: Weekly actions stay in context

A weekly action MUST keep its authorized scope and address the selected week. Controls MUST stay reachable on narrow screens.

#### Scenario: Select records and review issues

- **WHEN** a lead selects one or more records
- **THEN** bulk actions appear and disappear when the selection clears
- **AND** the issue count provides access to every issue and its location

#### Scenario: Compare adjacent weeks

- **WHEN** a reader opens history
- **THEN** each week has one summary row with the first visible difference from the previous week
- **AND** additional details expand on request without exposing hidden drafts

#### Scenario: Inspect the draft scope

- **WHEN** a head or viewer opens a report
- **THEN** the current draft scope is explicit and a nearby action hides drafts when shown
- **AND** the action cannot grant access to an unauthorized draft

#### Scenario: Recover a failed PDF

- **WHEN** a head opens a report or an administrator opens Jobs
- **THEN** authorized PDF failures remain reachable without a permanent PDF exports navigation item
- **AND** an existing direct recovery link still enforces the same access checks

#### Scenario: Open an outstanding week

- **WHEN** an administrator uses the mobile section selector
- **THEN** the outstanding week and count lead to that week, even if it is not the current week

#### Scenario: Recognize the last session

- **WHEN** sign-in shows a previous session at narrow width or enlarged text
- **THEN** the role and its separator stay with the name and role buttons remain aligned
