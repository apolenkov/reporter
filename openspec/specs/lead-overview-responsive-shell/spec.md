# lead-overview-responsive-shell Specification

## Purpose

Explains submission at the point of action in the Lead Overview: visible blockers, a reachable Submit on a phone, and a confirmation that names every status it would promote.

## Requirements

### Requirement: The overview exposes actionable submission issues

The overview MUST show its submission blockers as a visible Before you submit list. Each actionable entry MUST identify the problem and take the Lead to the corresponding field or action, opening its collapsed parent when necessary. Submit and the list MUST use the same readiness state.

#### Scenario: A saved risk has missing impact

- **WHEN** the report is editable and the risk blocks submission
- **THEN** the list identifies the record and its missing information and the Lead can navigate to the affected control

### Requirement: Explain submission at the point of action

The blocked Submit action MUST reveal the linked issues beside the toolbar. On a phone Submit MUST remain reachable at the bottom. Confirmation MUST list each status that would be set On Track, including product and stage names, and allow the Lead to set statuses first or explicitly accept promotion.

#### Scenario: A Lead has unset statuses

- **WHEN** the Lead opens confirmation
- **THEN** all affected identities are listed and the Lead can return to set them without submitting
