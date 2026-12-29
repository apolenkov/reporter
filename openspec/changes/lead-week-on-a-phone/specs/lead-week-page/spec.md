## ADDED Requirements

### Requirement: The lead's week has its own layout on a phone

Below 48rem the lead week page MUST show the field for this week's work on the first screen. One unit
card MUST be open at a time, and opening another MUST fold it without changing the folds remembered
for a wide screen. A record MUST take two lines: its text, then its status and priority. The row MUST
only show the status. Its other actions MUST stand behind one menu that lists only what works now.
Data, validation, rights and saving MUST be shared with the wide layout.

#### Scenario: a lead opens the week on a phone

- **WHEN** a lead opens an editable week at 360px without a previous choice in this tab
- **THEN** the first unit card is open and its field for this week's work is on the first screen
- **AND** the other cards show their name, record count and risks

#### Scenario: a lead opens another card

- **WHEN** the lead opens a folded card
- **THEN** the card that was open folds
- **AND** the pressed header keeps its place on the screen
- **AND** each heading has a visible disclosure arrow, including without hover
- **AND** if scrolling reaches the top, the card starts at the tap and closes the remaining gap smoothly unless reduced motion is requested

#### Scenario: A lead reloads a week on a phone

- **GIVEN** the lead opened another card or folded the last open card
- **WHEN** the same lead reloads this report in the same tab
- **THEN** the phone restores that choice without changing the wide layout
- **AND** another lead or another report starts with its own choice
- **AND** when the chosen card is gone the first available card opens

### Requirement: A record opens in its own window on a phone

Below 48rem an editable record MUST open over the whole screen with its text, status and the reason of
a pause. The remaining fields MUST stand behind one line that names their values, and that line MUST
open when one of them fails validation. The window MUST have one Save button and MUST ask before it
drops unsaved text.

#### Scenario: a lead changes the status

- **WHEN** the lead opens a record, picks "Paused" and saves without a reason
- **THEN** the window stays open and names the missing reason

#### Scenario: a lead closes a changed record

- **WHEN** the lead closes the window after typing
- **THEN** the form asks whether to discard the changes

### Requirement: Responsive controls have one owner

The catalogue MUST limit collapsed titles with CSS, retain their accessible names and display the full title when expanded. A stage assignment MUST have one mounted editor across viewport sizes.

#### Scenario: Resize during a stage change

- **WHEN** the viewport crosses the phone breakpoint before confirmation
- **THEN** the selection survives, only one set of controls is available and confirmation sends at most one change

#### Scenario: A feedback launcher shares the phone screen with the stage editor

- **WHEN** an administrator opens the stage editor with the feedback launcher visible
- **THEN** the entire Done button remains clear of the launcher

### Requirement: Sign-in fits a narrow screen

Sign-in choices and failure messages MUST remain readable at 360px with text enlarged to 160%.

#### Scenario: Retry on a phone

- **WHEN** sign-in fails on a narrow screen
- **THEN** the explanation and retry action fit without horizontal scrolling
- **AND** each available role has its own row
