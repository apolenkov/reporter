## ADDED Requirements

### Requirement: Lead login respects an existing publication

When the lead has no active draft section and a non-archived publication covers today, login SHALL NOT create an overlapping report. Only an existing section belonging to this lead in a reopened week MAY be returned for editing.

#### Scenario: Reopened week

- **GIVEN** the lead has a section in the reopened current week and no live draft
- **WHEN** the lead signs in again
- **THEN** the same section is available for editing and no period is created

#### Scenario: Published week or missing section

- **GIVEN** the current week is still published or has reopened without a section for this lead
- **WHEN** the lead signs in
- **THEN** sign-in succeeds without adding or exposing an editable section
