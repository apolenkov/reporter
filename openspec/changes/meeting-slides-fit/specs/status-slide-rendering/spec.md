## MODIFIED Requirements

### Requirement: Slide Deck Must Provide an Exit-Fullscreen Affordance

Every deck in fullscreen MUST show a permanent "Exit slide show (Esc)" button in the
bottom bar. `Esc` MUST always leave fullscreen. The deck state MUST follow the native
`fullscreenchange` event. On entering fullscreen the focus MUST move to the deck; on
leaving it MUST return to the "Show full screen" button. The document-wide `f`
shortcut MUST have a single owner per deck.

#### Scenario: a lead enters fullscreen and finds a visible exit

- **WHEN** a lead, head or viewer starts the show
- **THEN** the exit button is visible on every slide and names the `Esc` key
- **AND** clicking it returns the reader to the report page

#### Scenario: the deck shows an Esc hint on entering fullscreen

- **WHEN** any deck enters fullscreen
- **THEN** the exit button names `Esc` for as long as the show lasts, without a timed hint
- **AND** pressing `Esc` returns the user to the report page

#### Scenario: exiting via Esc keeps the toggle correct and restores focus

- **WHEN** the user leaves fullscreen by pressing `Esc`
- **THEN** the strip and the "Show full screen" button are back
- **AND** the focus is on that button

### Requirement: Paused and postponed rows keep the frame language

A slide MUST distinguish in-progress, paused, planned, done and postponed records by an
icon of a distinct shape with hidden text, using one word per status. A planned record
MAY use a plain bullet in the next plans column. Color MUST NOT be the only sign.

#### Scenario: paused item on the slide

- **WHEN** a paused current item renders beside an in-progress one
- **THEN** their icons differ in shape
- **AND** assistive technology reads "Paused"

#### Scenario: postponed item is distinct from planned

- **WHEN** a postponed next item renders beside a planned one
- **THEN** the postponed one shows its own icon and hidden text instead of a bullet

### Requirement: Slide paging shortcuts preserve browser and assistive input

The lead, head and viewer decks MUST page for an UNMODIFIED `ArrowLeft`,
`ArrowRight`, `Home` or `End` keydown outside form controls and contenteditable
content. `Home` MUST show the first slide and `End` the last one. The deck MUST ignore
Ctrl, Meta, Alt or Shift modifiers: a modified keydown MUST NOT change the slide or
call `preventDefault`. An empty deck MUST ignore these keys.

#### Scenario: Modified arrows keep their browser and AT behavior

- **WHEN** the deck has focus and the user presses a paging key with Ctrl, Meta, Alt
  or Shift
- **THEN** the slide does not change
- **AND** the event is not prevented

#### Scenario: Plain arrows still page

- **WHEN** the deck has focus and the user presses an unmodified `ArrowRight` or
  `ArrowLeft`
- **THEN** the next or previous slide is shown
- **AND** the deck prevents the browser default

#### Scenario: Home and End

- **WHEN** the deck has focus and the user presses `End` and then `Home`
- **THEN** the last slide is shown and then the first one

#### Scenario: Editor input keeps its arrow behavior

- **WHEN** a paging keydown originates in a form control or contenteditable element
- **THEN** the deck does not page and does not prevent the default

## ADDED Requirements

### Requirement: Decks keep the selected slide through content refreshes

The lead, head and viewer decks MUST identify the selected slide by product and part,
not by position. When the selected part is gone but its product remains, the deck MUST
show the last part of that product. When the product is gone, the deck MUST show the
first slide instead of an empty state while any slide exists.

#### Scenario: A slide inserted before the selection does not change it

- **WHEN** a refetch adds a slide that sorts before the selected one
- **THEN** the same slide remains selected at its new position

#### Scenario: An edit shortens the product

- **GIVEN** the lead views the second of two slides of a product
- **WHEN** a saved edit makes the product fit one slide
- **THEN** that slide is shown

#### Scenario: The selected product is removed

- **WHEN** a refetch removes the selected product while others remain
- **THEN** the first slide renders and no empty state is shown

## REMOVED Requirements

### Requirement: The lead slide deck clamps an out-of-range selected index

**Reason**: The lead deck now remembers the slide itself, not its index.

**Migration**: See "Decks keep the selected slide through content refreshes".

### Requirement: The head slide deck keeps the selected slide through content refreshes

**Reason**: The rule now covers all decks and products that become shorter.

**Migration**: See "Decks keep the selected slide through content refreshes".
