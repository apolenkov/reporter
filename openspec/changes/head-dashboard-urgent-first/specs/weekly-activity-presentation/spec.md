## ADDED Requirements

### Requirement: Activity disclosures read as buttons and name their visible summary

Each Activity direction disclosure on the head report MUST have a visible
chevron, look like a control, and expose an accessible name that begins with its
visible summary text including the activity and author context. When all four
record counts are zero the disclosure MUST render as plain text and no button
MUST be rendered.

#### Scenario: Head reads an activity with records

- **WHEN** an activity has at least one current item, next item, risk or decision
- **THEN** the disclosure button shows a chevron and its accessible name starts
  with its visible summary
- **AND** activating it keeps its visible summary and toggles `aria-expanded`

#### Scenario: All four counts are zero

- **WHEN** an activity has zero current items, zero next items, zero risks and
  zero decisions
- **THEN** the summary renders without a disclosure button
