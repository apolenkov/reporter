## ADDED Requirements

### Requirement: Slide keys work on entry

The deck SHALL handle Left, Right, Home and End without a preliminary click. Fields, menus and dialogs retain their keys.

#### Scenario: Slide keys work on entry

- **WHEN** a reader presses End directly after opening slides
- **THEN** the last slide appears without moving focus

### Requirement: Slide links preserve position

Reader slides SHALL use a one-based slide parameter and replace the current history entry. A scope change resets the selection. Mode changes retain it and unrelated filters.

#### Scenario: Slide links preserve position

- **WHEN** a reader opens a link beyond the last slide
- **THEN** the last slide is selected

### Requirement: Product disclosure survives a return

The reader SHALL remember product expansion, the submission filter and the scroll offset for the same user and report during navigation in one tab. A fresh sign-in starts with the defaults. Only identifiers, display flags and the offset may be stored.

#### Scenario: Product disclosure survives a return

- **WHEN** a reader returns to a report after expanding a product
- **THEN** that product is open and other reports keep their own defaults

#### Scenario: Return from history to a draft

- **WHEN** a reader opens a draft product, scrolls down, visits History and goes back
- **THEN** the draft remains visible and expanded at the saved offset unless a link targets a specific section

### Requirement: Export availability is visible before publication

The reader SHALL show a disabled PDF control on unpublished weeks with a keyboard-accessible reason. Existing role restrictions remain in force.

#### Scenario: Export availability is visible before publication

- **WHEN** a reader opens a reopened report
- **THEN** the PDF control explains the publication prerequisite without starting an export

### Requirement: Reader group appears below the week

The report SHALL display the known session group below the title on screens narrower than xl without another request.

#### Scenario: Reader group appears below the week

- **WHEN** no group name is available
- **THEN** the header omits the group line
