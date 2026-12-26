## ADDED Requirements

### Requirement: Slide rows do not repeat their text in a hover tooltip

A slide row MUST NOT render a hover or focus tooltip repeating its text and
details. The row remains an activatable disclosure that reveals its details on
click or keyboard activation, and Escape collapses it and returns focus to the
row.

#### Scenario: A reader hovers a slide row

- **WHEN** the pointer moves over a slide row
- **THEN** no tooltip repeats the row text or its details

#### Scenario: A reader opens a slide row

- **WHEN** the reader clicks or presses Enter or Space on the row
- **THEN** its details become visible
- **AND** pressing Escape hides them and returns focus to the row
