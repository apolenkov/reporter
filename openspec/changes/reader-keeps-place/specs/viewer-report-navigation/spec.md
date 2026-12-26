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
