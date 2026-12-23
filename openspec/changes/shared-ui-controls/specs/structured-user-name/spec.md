## MODIFIED Requirements

### Requirement: Admin user form edits the structured parts

The admin Add/Edit-user dialog SHALL present three inputs — `Last name`,
`First name`, `Middle name` (English labels) — instead of a single `Name`
input, and on save MUST send the three parts plus the recomputed `name`.

#### Scenario: labels are English

- **WHEN** the dialog renders in English
- **THEN** the visible field labels are "Last name", "First name", "Middle name"
  (no hardcoded Cyrillic in the component)

#### Scenario: required parts gate save

- **WHEN** the admin activates Save while `Last name` or `First name` is empty
- **THEN** nothing is sent, each empty part shows its error and the first one receives focus
- **AND** an empty `Middle name` does not block save

#### Scenario: edit pre-fills parts

- **WHEN** an existing user is opened for edit
- **THEN** the three inputs are pre-filled from the stored parts
