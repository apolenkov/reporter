## MODIFIED Requirements

### Requirement: Previously planned MUST remain neither a move source nor a move target

Previously planned content in the Report Overview MUST remain read-only with respect to week moves: a Previously planned item MUST NOT expose a week-move icon or keyboard shortcut. No direct-manipulation control MUST write to the previous period; every move writes only the selected week's occurrence through the canonical draft save path.

#### Scenario: no move control targets Previous

- **WHEN** Overview renders a Previously planned item
- **THEN** the item shows no week-move icon and no keyboard shortcut moves it
- **AND** its text, outcome, and lineage remain visible and unchanged

#### Scenario: a move writes only the selected week's occurrence

- **WHEN** the lead moves an item between Current and Next by icon or keyboard
- **THEN** the write goes through the canonical draft save path of the selected section
- **AND** no row in the previous period is created or modified
