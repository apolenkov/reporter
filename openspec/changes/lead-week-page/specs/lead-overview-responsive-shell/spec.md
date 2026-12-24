## MODIFIED Requirements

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
