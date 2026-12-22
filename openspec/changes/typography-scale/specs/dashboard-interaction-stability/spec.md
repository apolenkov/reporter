## MODIFIED Requirements

### Requirement: Dashboard queue action tiers are visually equivalent

At desktop width, Dashboard controls within the same action tier MUST use the same outer height, width, alignment, and reserved geometry. Summary-row primary actions and disclosure controls MUST each fill a `6.75rem` track, which holds the longest Russian summary label with its icon at the 13px step. Expanded-row actions MUST each fill a `9.25rem` cell and use the shared `44px` action height. Different labels, icons, pending copy, and disclosure state MUST NOT resize an individual control.

#### Scenario: Head compares queue actions in one expanded row

- **WHEN** the Head expands a submitted lead row
- **THEN** `Review` and `Less` fill equal summary-row tracks
- **AND** `Open`, `Request changes`, and `Revoke` use equal expanded-row cells
- **AND** every visible queue action remains vertically centered on the same baseline

#### Scenario: An action changes its visible label

- **WHEN** a disclosure or mutation changes a queue action label
- **THEN** the control retains its exact outer width and height
- **AND** adjacent controls retain their coordinates

#### Scenario: The disclosure label is Russian

- **WHEN** the summary row shows `Подробнее` with its chevron
- **THEN** the label and the chevron both fit inside the control
