# lead-overview-responsive-shell Specification

## Purpose

Explains submission at the point of action in the Lead Overview: visible blockers, a reachable Submit on a phone, and a confirmation that names every status it would promote.

## Requirements

### Requirement: The overview exposes actionable submission issues

The overview MUST show its submission blockers as a visible Before you submit list. Each actionable entry MUST identify the problem and take the Lead to the corresponding field or action, opening its collapsed parent when necessary. Submit and the list MUST use the same readiness state.

On the lead week page the list MUST sit below the unit cards, collapsed by default; `Submit` MUST reveal it and move focus to it.

#### Scenario: A saved risk has missing impact

- **WHEN** the report is editable and the risk blocks submission
- **THEN** the list identifies the record and its missing information and the Lead can navigate to the affected control

### Requirement: Explain submission at the point of action

The blocked Submit action MUST reveal the linked issues below the unit cards. On a phone Submit MUST remain reachable in a bar pinned to the bottom of the screen. Confirmation MUST list each status that would be set On Track, including product and stage names, and allow the Lead to set statuses first or explicitly accept promotion.

#### Scenario: A Lead has unset statuses

- **WHEN** the Lead opens confirmation
- **THEN** all affected identities are listed and the Lead can return to set them without submitting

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
