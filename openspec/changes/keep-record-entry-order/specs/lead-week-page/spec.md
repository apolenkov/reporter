## MODIFIED Requirements

### Requirement: The lead week page MUST open with the week and one state line

The page where a lead fills a week MUST show the heading `Week of {range}` with previous and next arrows whose targets are at least 44 px, one line with the report state and the deadline under it, and Slides, `More report actions` and the completion action beside it. This requirement applies to the lead page instead of the header requirements of `lead-header-clarity` (`Lead report header states one lifecycle line`, `Lead report header shows the deadline and time left`, `Lead overview keeps the first record in the first viewport`, `Report and Slides stay reachable from the wide overview toolbar`, `Period controls stack consistently on narrow report toolbars`); the new rules are the ones in force for the lead page. No report function MUST disappear: rare controls move into `More report actions` or open in place.

#### Scenario: A draft week

- **WHEN** a lead opens an editable draft
- **THEN** one state line carries the save status and the short deadline with its time zone
- **AND** the full deadline with the time zone stays available in accessible text and in `More report actions`

#### Scenario: A report that can no longer be edited

- **WHEN** the report is submitted, published or archived
- **THEN** the state line shows that lifecycle state and the unit cards keep the same look without any write control: `Last week` first, then `This week` and `Next week` side by side, with saved risks and decisions open

#### Scenario: An edit and Undo on a small phone

- **WHEN** a lead opens an entry and saves it at 360 px with 160% text
- **THEN** the short edit hint and Undo MUST leave the entry field in place
- **AND** save failures and offline messages MUST remain fully visible, with actions wrapping below when needed

### Requirement: The lead week cards MUST show two weeks and quiet records

An editable unit card MUST show the unit name, its status as a dot and a word, a count of risks and decisions that opens them in place, `+ Risk` and `+ Decision`, and two columns `This week` and `Next week` with an entry input directly under each column heading, above that column's rows. The input MUST keep the same size and place in both states (the plain field and the opened creation editor), a confirmed Enter MUST leave it in place, empty and focused, and new records MUST appear in entry order, newest last within the same priority and column. Each new record MUST flash once in a token colour and be announced through a live region, without motion when the reader asked for reduced motion. Priority MUST be quiet text under or beside the record. Green MUST be used only for actions, and the page background MUST be plain, without grid or colour spots.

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
- **THEN** the card states both counts and keeps the records closed until the count is activated
- **AND** an incomplete, new, edited or linked record is open

#### Scenario: Five records in one card

- **WHEN** a lead saves five consecutive unranked entries in one column
- **THEN** the column, its reloaded view and the submitted report show all five in entry order
- **AND** the entry field stays in place after each successful save
