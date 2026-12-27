## MODIFIED Requirements

### Requirement: Job print preserves frozen Activity content

The job-bound print projection MUST render Activity-parented items, risks, and
decisions exclusively from the validated frozen publication snapshot. It MUST
preserve each record identity exactly once, identify its Activity, and retain
the persisted section author's id, name, and initials in the projection. A
status-only Activity MUST remain visible with its canonical frozen status.
Ranked Activity items MUST be marked `Priority` on the printed record, without a number.
The print path MUST NOT read mutable live sections or merge display-only
Everyone content.
The Executive Summary MUST count blocked and at-risk Activities alongside
Products, and its decision total MUST include Activity-parented decisions.

#### Scenario: frozen Activity has records from multiple authors

- **GIVEN** a job snapshot whose own sections contain records for one Activity
  from multiple authors
- **WHEN** the print template reaches its ready state
- **THEN** every Activity item, risk, and decision is rendered exactly once
- **AND** the Activity name and each contributing author remain identifiable
- **AND** no mutable live or Everyone-only record is included

#### Scenario: frozen Activity has status but no records

- **GIVEN** a job snapshot containing a status-only Activity
- **WHEN** the print template renders Activity reports
- **THEN** the Activity and its canonical frozen status remain visible
- **AND** its section author remains identifiable as a contributor

#### Scenario: Activity content contributes to the executive summary

- **GIVEN** a frozen snapshot with an at-risk Activity and an Activity decision
- **WHEN** the print template renders the Executive Summary
- **THEN** the at-risk total includes the Activity
- **AND** the decision total includes the Activity decision

### Requirement: Printed next items preserve workflow meaning

Every printed next-week item MUST show a visible English workflow label. In
particular, Planned and Postponed MUST remain distinguishable through text so
their meaning survives grayscale printing. A ranked next item MUST also show `Priority`, without a number.

#### Scenario: planned and postponed items print together

- **GIVEN** a frozen snapshot with one Planned and one Postponed next item
- **WHEN** the job template renders the next-week list
- **THEN** each row shows its corresponding English workflow label
- **AND** the distinction does not rely on color
