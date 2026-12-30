## ADDED Requirements

### Requirement: The lead opens the latest eligible reporting period

The active section for a lead MUST prefer an open report over a scheduled one,
then the latest period start. Live reporting periods cannot overlap.
Creation time MUST NOT decide between those periods. Eligibility, provisioning
and the selection order for other roles MUST stay unchanged.

#### Scenario: An older report was created with the current one

- **GIVEN** the lead has eligible sections for two open weeks created at the same instant
- **WHEN** the lead signs in
- **THEN** the later week and its own section open together
- **AND** the lead can still navigate back to the earlier week

### Requirement: A finished save keeps the cursor where the lead is

A save that finishes MUST NOT move the cursor out of another field the lead has moved to. Text typed
while a save runs MUST wait and be saved after it.

#### Scenario: The lead types on while a save runs

- **WHEN** the lead saves a record, moves to another field and types before the save finishes
- **THEN** the cursor stays in that field and the typed text is saved after the first save
