## MODIFIED Requirements

### Requirement: The lead week cards MUST show two weeks and quiet records

An editable unit card MUST show the unit name, its status as a dot and a word, a count of risks and decisions or the words `No risks`, `+ Risk` and `+ Decision`, and two columns `This week` and `Next week` with an entry input directly under each column heading, above that column's rows. The input MUST keep the same size and place in both states (the plain field and the opened creation editor), a confirmed Enter MUST leave it in place, empty and focused, and new records MUST appear in entry order, newest last within the same priority and column. Each new record MUST flash once in a token color and be announced through a live region, without motion when the reader asked for reduced motion. Priority MUST stay next to the end of the record as quiet text, the word `Priority` («Приоритет») without a number. Green MUST be used only for actions, and the page background MUST be plain, without grid or color spots.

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

The editable week MUST use the same header and columns for every reporting unit. Only assigned stages appear. The name, status and record counts share a line on wide cards. On narrow cards the status and counts appear below the name. An open card MUST name missing information at the affected field or row. A folded card MUST summarise hidden issues in words. The review header MUST reserve the same height for a single-line name with or without record counts. The add and fold controls MUST stay aligned independently of the summary. Clicking non-interactive header content MUST toggle the existing disclosure without interfering with text selection or other buttons.

#### Scenario: The lead selects a different status

- **WHEN** a lead changes the status of an editable item
- **THEN** one status icon opens the menu, with the current choice checked and no adjacent arrow
- **AND** the text starts at the same position and a reason prompt opens below it without narrowing it

#### Scenario: The lead changes tabs and checks a pause

- **WHEN** the lead moves between the three tabs
- **THEN** the tab baseline stays aligned to both card edges and the fold-all action does not move it
- **AND** all three tabs reserve the same space for a count even when the count is zero
- **AND** an unavailable week arrow is muted and unfilled, with its explanation still accessible
- **AND** preview counts remain next to their status and a pause reason starts under its title
- **AND** the carry list uses the same surface, disclosure arrow and primary action corners as the rest of the week
- **AND** on a phone the record text and explanation precede the status and controls, including at large text sizes
- **AND** the week range can wrap between dates and keeps each day with its month when they fit

#### Scenario: A lead reads and edits a long record

- **WHEN** the title wraps, the lead selects it and then chooses a status
- **THEN** the full title is readable and the status and pencil keep their places
- **AND** the icon identifies the current value and the status menu on hover and focus
- **AND** tapping the question mark shows the missing status explanation above the menu choices
- **AND** the review keeps the status by the title when a reason or history is present
- **AND** the previous week has a separate muted surface, with a divider between adjacent working lists

#### Scenario: An activity has a name for just this report

- **WHEN** the lead opens its name editor
- **THEN** it appears immediately below the activity header and explains the scope of the change
- **AND** saving and cancelling return focus to the name edit action

#### Scenario: A lead reads a single populated column

- **WHEN** there are current entries and no plans
- **THEN** each current entry, its status and its edit control stay under the current-week field
- **AND** when only plans exist each plan remains under the next-week field
- **AND** wide cards retain the centre divider and both widths in edit and review
- **AND** adding the first plan leaves the opposite title, status and pencil in place
- **AND** when editing side by side or stacked, the two weeks have distinct, quiet backgrounds and primary text stands out from notes in either theme
- **AND** the distinction between weeks remains clear from their headings without relying on colour

#### Scenario: The lead compares a draft with its slides

- **WHEN** a draft product has no stage marks and no complete risk
- **THEN** the editor, submission preview, author's slides and personal history show the default on-track mark that submission will apply
- **AND** the same button keeps its size and position when the author switches between the form and slides
- **AND** the previous-week empty state describes the absence of open items even when the current week contains a carry-over
- **AND** a submitted report or a different author's draft retains its recorded statuses

## ADDED Requirements

### Requirement: Leads navigate between their report and history

Lead navigation MUST omit Trends on all widths. The existing Trends route and other roles' navigation MUST remain available.

#### Scenario: A lead opens the week menu

- **WHEN** the lead opens desktop or mobile navigation
- **THEN** Report and History remain available without a Trends link
- **AND** opening a saved Trends address still works

### Requirement: Restore only the current person's work

The week MUST store fold choices separately by user and report. The current tab MAY retain unsaved input for at most 30 minutes. Restoration MUST require the same signed-in user, report, editable section and target. It MUST preserve the input mode and MUST NOT replay a submission.

#### Scenario: The user signs back in

- **GIVEN** an unfinished new entry, edit, risk, decision or note
- **WHEN** the author returns through a reload or a normal navigation within 30 minutes
- **THEN** the original editor offers the unsaved values once, without replacing newer input
- **AND** saving a restored new entry with Enter leaves focus in the same object and week for the next line
- **AND** an edit targets the same record even if its database row identifier has changed

#### Scenario: A multiline paste fails while another field has input

- **GIVEN** a rejected paste in this week and unsaved text in next week
- **WHEN** the same author reloads the editable report within 30 minutes
- **THEN** each field offers its own text without sending a request
- **AND** a batch already present in the saved section is not offered again

#### Scenario: A handoff no longer applies

- **WHEN** the data expired, was submitted or discarded, or the section is no longer editable
- **THEN** the report opens without restoring or submitting that data
- **AND** unavailable or malformed tab storage cannot prevent editing

#### Scenario: Two people use the same browser

- **WHEN** another user opens the same report
- **THEN** neither the draft nor the first user's fold choices are reused
