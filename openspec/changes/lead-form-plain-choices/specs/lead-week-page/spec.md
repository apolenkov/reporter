## MODIFIED Requirements

### Requirement: The lead week cards MUST show two weeks and quiet records

An editable unit card MUST show the unit name and, on a line under it, its status as a dot and a word, a count of risks and decisions or the words `No risks`, `+ Risk` and `+ Decision`, and two columns `This week` and `Next week` with an entry input directly under each column heading, above that column's rows. The input MUST keep the same size and place in both states (the plain field and the opened creation editor), a confirmed Enter MUST leave it in place, empty and focused, and new records MUST appear in entry order, newest last within the same priority and column. Each new record MUST flash once in a token color and be announced through a live region, without motion when the reader asked for reduced motion. Priority MUST be quiet text under or beside the record, the word `Priority` («Приоритет») without a number. Green MUST be used only for actions, and the page background MUST be plain, without grid or color spots.

#### Scenario: The lead writes at the top of a column

- **WHEN** the lead opens a card and starts typing under `This week`
- **THEN** the field is the first thing under the column title, above the records, and opening or saving does not move it or the rows
- **AND** after a save with Enter the same field is empty and still focused

#### Scenario: A record was just added

- **WHEN** the new record appears in its column
- **THEN** its row is tinted for about a second and the screen reader hears it announced
- **AND** a reader with reduced motion gets the tint without the animation

#### Scenario: A unit with saved risks and decisions

- **WHEN** a unit has two risks and two decisions, all complete
- **THEN** the card states both counts and shows both risks followed by both decisions below the columns, with edit and delete controls for owned records
- **AND** an incomplete, new, edited or linked record is open

#### Scenario: Five records in one card

- **WHEN** a lead saves five consecutive unranked entries in one column
- **THEN** the column, its reloaded view and the submitted report show all five in entry order
- **AND** the entry field stays in place after each successful save

### Requirement: A mark without its risk MUST be named in plain words

On the lead page a unit marked red or yellow without a matching risk, and raised by no other risk, MUST read `No status` («Нет статуса»).

#### Scenario: A red mark without a blocker

- **WHEN** a unit is marked red and has no blocking risk
- **THEN** the card reads `No status`

### Requirement: Week controls keep a stable position

The editable week MUST use the same header and columns for every reporting unit. Only assigned stages appear. The name keeps its own line with any name edit control; the status, the record counts and what the report still needs from the card stand on a line under it. What is missing MUST be said in words (`Nothing for this week yet`, `A record needs a status`, `A record is unfinished`), not as a number of errors. The add and fold controls MUST stay aligned independently of the summary. Clicking non-interactive header content MUST toggle the existing disclosure without interfering with text selection or other buttons.

#### Scenario: The lead selects a different status

- **WHEN** a lead changes the status of an editable item
- **THEN** one status icon and one menu arrow remain, with the current choice checked in the menu
- **AND** the text starts at the same position and a reason prompt opens below it without narrowing it

#### Scenario: The lead changes tabs and checks a pause

- **WHEN** the lead moves between the three tabs
- **THEN** the tab baseline stays aligned to both card edges and the fold-all action does not move it
- **AND** an unavailable week arrow is muted and unfilled, with its explanation still accessible
- **AND** preview counts remain next to their status and a pause reason starts under its title
- **AND** the carry list uses the same surface, disclosure arrow and primary action corners as the rest of the week
- **AND** at large text sizes on a phone, the review title has room below a missing status and its correction button
