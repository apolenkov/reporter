## MODIFIED Requirements

### Requirement: Double-click opens the record editor on own slide rows

The lead deck on `/reporter/report/[id]?mode=slides` MUST open the edit dialog of an own
item, risk or decision when the author double-clicks its row or activates its Edit
button. The button MUST be reachable by keyboard, support Enter and Space, be visible on
hover, on focus and always on touch screens, and MUST NOT change the slide layout. A
single click on a row MUST NOT open the editor. The dialog MUST be pre-filled with the
record's current values and reuse the lead form's field editors and existing tRPC save
mutations; the system MUST NOT introduce new write endpoints for this surface. The
dialog MUST be visible in fullscreen.

#### Scenario: Author edits an item from the slide

- **WHEN** the section author double-clicks their own item on the slide and saves a
  text change in the dialog
- **THEN** the existing item mutation persists the change with its stableId lineage
- **AND** the slides are laid out again with the new text without a page reload

#### Scenario: Author deletes a risk from the slide

- **WHEN** the author opens the dialog on their own risk and confirms Delete
- **THEN** the record is removed via the existing delete path and leaves the slide

#### Scenario: Author reads and edits a row with the keyboard

- **WHEN** the author reads their own row, whose text is complete without expanding,
  moves the focus to its Edit button and presses Enter or Space
- **THEN** the editor opens
- **AND** Space does not scroll the page
