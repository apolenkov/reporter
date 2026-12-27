# lead-week-page Specification

## Purpose

Open the lead's week page on the input: the heading names the week with one
state line, the steps are thin tabs, the cards show two weeks with quiet
records, and rare actions are spelled out in the menu without the phone action
bar covering input or focus.

## Requirements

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

### Requirement: The lead week steps MUST be thin tabs

The three steps of the lead page MUST be thin tabs, and this applies instead of the `lead-weekly-v4-flow` step names and primary progression actions and of the `lead-header-clarity` requirement `Lead guided step cards share one height`; the new rules are the ones in force for the lead page. The carry-over, preview and write guarantees of `lead-weekly-v4-flow` remain in force.

#### Scenario: The steps render

- **WHEN** an editable lead opens the page
- **THEN** the tabs are Last week, This and next and Review with no step cards

### Requirement: The lead week cards MUST show two weeks and quiet records

An editable unit card MUST show the unit name, its status as a dot and a word, a count of risks and decisions, `+ Risk` and `+ Decision`, and two columns `This week` and `Next week` with an entry input directly under each column heading, above that column's rows. The input MUST keep the same size and place in both states (the plain field and the opened creation editor), a confirmed Enter MUST leave it in place, empty and focused, and new records MUST appear in entry order, newest last within the same priority and column. Each new record MUST flash once in a token color and be announced through a live region, without motion when the reader asked for reduced motion. Priority MUST be quiet text under or beside the record. Green MUST be used only for actions, and the page background MUST be plain, without grid or color spots.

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

On the lead page a unit marked red or yellow without a matching risk MUST read `Blocked, no reason given` or `At risk, no risk given` beside the status dot.

#### Scenario: A red mark without a blocker

- **WHEN** a unit is marked red and has no blocking risk
- **THEN** the card reads `Blocked, no reason given`

### Requirement: Rare actions MUST be spelled out in the menu

Each action in `More report actions` MUST be one full-width control named by its visible words, at least 44 px tall on a phone; an unavailable action MUST stay focusable and give its reason.

#### Scenario: The lead fills the report from a past one on a phone

- **WHEN** the lead opens `More report actions` and presses the words `Fill from most recent submitted period`
- **THEN** the confirmation for that period opens

### Requirement: The first entry input MUST be near the top

For a draft without banners opened on `This and next`, the first entry input MUST start no lower than 380 px at 1440×900 and 430 px at 360×800.

The page MUST open at its top. The caret MUST be placed in the first entry input only when that input is fully inside the first screen; otherwise the heading takes the focus.

#### Scenario: The page is measured

- **WHEN** the draft is rendered at 1440×900 or 360×800
- **THEN** the first entry input is within the stated height

### Requirement: The phone action bar MUST NOT cover input or focus

Below 48rem the action group MUST be pinned to the bottom with a short save status and the same completion action, controls MUST be at least 44 px, and the bar MUST NOT cover an entry input or a focused control. Below a viewport height of 32rem it MUST stay in normal flow.

#### Scenario: Keyboard focus reaches the end of the page

- **WHEN** the lead tabs to the last input on a phone
- **THEN** the focused control is fully above the bar

### Requirement: All signed-in pages share one quiet header

The application MUST show a single row with the brand, plain text links and
a bold active link on a flat background. The name on wide screens and the
Menu button on smaller ones MUST open the same keyboard-accessible menu with
identity, role, department, quick jump, language, theme and sign out.
Its row MUST reserve the same height across roles and during session loading.

#### Scenario: A reader changes sections

- **WHEN** a reader opens history, trends, status, slides, exports or administration
- **THEN** the header and plain page background match the week and dashboard
- **AND** full-screen slides retain their existing presentation

#### Scenario: Other roles open their weekly reports

- **WHEN** a head, admin or viewer opens an individual report in document mode
- **THEN** the same quiet application header appears

#### Scenario: A head or admin opens the dashboard

- **WHEN** a head or admin opens the dashboard
- **THEN** the quiet application header appears

#### Scenario: The lead opens the menu by name

- **WHEN** the lead activates their name and then closes the menu
- **THEN** focus returns to the name button

### Requirement: Card commands MUST rest visible and hold their place

On the lead week page every card command MUST be visible at rest, in a quiet colour, and MUST keep one place: the fold control sits at the same edge of the card header whatever counts and buttons appear beside it, and a collapsed card still shows the unit name, its status and its record counts. Above the cards, one button with a switching label (`Collapse all sections` / `Expand all sections`) folds and opens them all and shows only when the report has more than one card; the choice of folded cards MUST be remembered for the person and the report across a page reload, and a link to a record or a jump from `Review` MUST open the card that holds its target. A row's hover band MUST stay inside its column and MUST NOT cross into the neighbouring one.

#### Scenario: The lead folds every card

- **WHEN** a week with three cards is open and the lead presses `Collapse all sections`
- **THEN** all three cards are folded and the button now reads `Expand all sections`
- **AND** after a reload the same cards come back folded

#### Scenario: A link opens a folded card

- **WHEN** a record link or a `Review` entry points into a folded card
- **THEN** that card opens before the browser looks for its anchor
- **AND** the other cards keep their state

#### Scenario: Hovering a record in one column

- **WHEN** the pointer rests on an editable record
- **THEN** its highlight covers the record's own column only

#### Scenario: A record joins while its card is folded

- **WHEN** a record arrives at a folded card from the record panel or another tab
- **THEN** the fold shows how many records joined since the lead folded
- **AND** opening the card clears the count

### Requirement: The bare arrows MUST walk one column between its field and records

On the lead week page, while the entry field of a column is empty, `ArrowDown` MUST move focus to the first record of that column and `ArrowUp` back to it from the first record; from a record, the bare arrows MUST move focus to the next or previous record of the same column and to the entry field. As soon as the field holds text its arrows belong to the caret again. This applies to the week page only.

#### Scenario: Writing is finished and the lead checks the list

- **WHEN** the lead has saved a record and the field is empty again
- **THEN** `ArrowDown` puts the focus on the first record of the column

#### Scenario: A draft holds the field

- **WHEN** the field contains an unsent draft and the lead presses `ArrowDown`
- **THEN** the caret moves inside the draft and the focus stays in the field

### Requirement: Entry-form controls MUST reach the touch size

On the lead week page the `Details` and `Save` buttons of the entry form MUST be at least 44 px tall on every screen width.

#### Scenario: A thumb saves the record

- **WHEN** the lead opens the entry form on any screen
- **THEN** both `Details` and `Save` measure at least 44 px tall

### Requirement: Week controls keep a stable position

The editable week MUST use the same header and columns for every reporting unit. Only assigned stages appear. The name, status, emphasized error count and record counts precede any name edit control. The add and fold controls MUST stay aligned independently of the summary. Clicking non-interactive header content MUST toggle the existing disclosure without interfering with text selection or other buttons.

#### Scenario: The lead selects a different status

- **WHEN** a lead changes the status of an editable item
- **THEN** one status icon and one menu arrow remain, with the current choice checked in the menu
- **AND** the text starts at the same position and a reason prompt opens below it without narrowing it
