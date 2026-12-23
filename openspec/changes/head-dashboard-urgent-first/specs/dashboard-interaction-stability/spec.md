## MODIFIED Requirements

### Requirement: Dashboard queue actions do not shift during disclosure

At desktop width, every Dashboard queue row MUST reserve a stable track for its
primary action. Changing `Details` to `Less` MUST NOT move the primary action,
while the disclosure toggle keeps its leading edge and sizes to its content. The
expanded detail content MAY increase only the row height.

#### Scenario: Head expands and collapses a lead row

- **WHEN** the Head toggles a queue row from Details to Less and back
- **THEN** the primary action retains its exact horizontal coordinates
- **AND** the disclosure toggle keeps its leading edge, shows a non-shrinking chevron, and remains keyboard-focusable and linked to its detail region

### Requirement: Dashboard queue action tiers are visually equivalent

At desktop width, Dashboard controls within the same action tier MUST use the
same outer height and alignment. Summary-row primary actions MUST fill a
`6.75rem` track; the disclosure control MUST size to its content with a
non-shrinking chevron. Expanded-row actions MUST each fill a `12.5rem` cell
sized to hold the longest Russian action label on one line, and use the shared
`44px` action height. Different labels, icons, pending copy, and disclosure
state MUST NOT resize an individual primary or expanded-row control. Below the
small breakpoint expanded-row actions fill the available width instead of
overflowing it.

#### Scenario: Head compares queue actions in one expanded row

- **WHEN** the Head expands a submitted lead row
- **THEN** `Review` fills its summary-row track while `Less` fits its content and arrow
- **AND** `Open`, `Request changes`, and `Revoke` use equal expanded-row cells
- **AND** the longest Russian action label stays on one line
- **AND** every visible queue action remains vertically centered on the same baseline

#### Scenario: An action changes its visible label

- **WHEN** a primary or expanded-row mutation changes its visible label
- **THEN** the control retains its exact outer width and height
- **AND** adjacent controls retain their coordinates

#### Scenario: The disclosure label is Russian

- **WHEN** the summary row shows `Подробнее` with its chevron
- **THEN** the label and the chevron both fit inside the control
