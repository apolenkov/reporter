## ADDED Requirements

### Requirement: Quick jump MUST open on every signed-in screen without adding reads

After sign-in, pressing `Cmd+K` on macOS or `Ctrl+K` elsewhere MUST open a quick-jump palette, and the header menu MUST expose a visible `Quick jump` item with the same keys so a phone can open it. The palette MUST be a modal dialog with a `role="combobox"` search field, a `role="listbox"` list of options, arrow-key movement, Enter to go, Escape to close and focus returned to the opener. While any other modal dialog is open the shortcut MUST NOT open the palette. The palette MUST list only the pages of the current role's navigation menu, weeks from the report-list read that screen already performs for that role, and, on a report screen, the products and leads that screen has already loaded; a lead's own report offers products only. The option chosen with arrows MUST stay in view. Choosing a product MUST move focus to it, also when it appears only after the report switches its view. It MUST NOT start a new server request, MUST NOT introduce a new address and MUST NOT show another role's data.

#### Scenario: Lead jumps to a week from another screen

- **WHEN** a signed-in lead presses `Ctrl+K` or `Cmd+K` on the dashboard or history page, types part of a week label and presses Enter
- **THEN** the palette opens as a dialog with a combobox search field and a listbox of options
- **AND** the week option from the already-loaded report list is selected and navigation goes to that week's report
- **AND** no new server request for the palette is issued

#### Scenario: Report screen offers its products and leads

- **WHEN** the palette opens on a report screen that has already loaded the report
- **THEN** the options include products and leads of that report with no additional request
- **AND** options that belong to another role are not shown

#### Scenario: Another modal dialog suppresses the shortcut

- **GIVEN** a modal dialog is already open
- **WHEN** the user presses `Ctrl+K` or `Cmd+K`
- **THEN** the quick-jump palette does not open and focus stays in the open dialog

#### Scenario: Visible entry on a phone

- **WHEN** the user opens the header menu on a narrow screen
- **THEN** a `Quick jump` item with its key label is visible and opens the same palette

#### Scenario: Visible entry on a wide screen

- **WHEN** the user reads the header on a screen wide enough for the page links
- **THEN** a search icon button named `Quick jump` opens the palette, its hint names the keys, and no header control covers a page link

### Requirement: Shortcut list MUST show only shortcuts active here and now

Pressing `?` outside a text-entry field MUST open a dialog listing every keyboard combination that exists in the code for the current screen and the current role: moving a record between weeks, saving with `Ctrl/⌘+Enter`, saving and adding another with `Ctrl/⌘+Shift+Enter`, fullscreen `F` and slide arrows on slides, quick jump `Ctrl/⌘+K`, and `?` itself. Inside an input, textarea, select or editable field `?` MUST be typed as an ordinary character. All combinations MUST be described in one registry consumed by the dialog, the hints and `aria-keyshortcuts`. On macOS keys MUST read `⌘` and `⌥`; on other platforms `Ctrl` and `Alt`. Letter combinations MUST work on a Cyrillic layout by the physical key, and `?` MUST work when it is typed with Shift.

#### Scenario: Help opens outside a field and lists the screen's shortcuts

- **WHEN** a lead on the report overview presses `?` with focus outside an input
- **THEN** a dialog opens listing record save, save-and-add-another, week moves, quick jump and help
- **AND** slide-only shortcuts are not listed on the overview

#### Scenario: Question mark is ordinary input inside a field

- **WHEN** focus is in a text field of a record editor and the user types `?`
- **THEN** the character is inserted and the shortcut list does not open

#### Scenario: Platform labels

- **WHEN** the same combination is shown on macOS and on another platform
- **THEN** macOS shows `⌘` and `⌥` while the other platform shows `Ctrl` and `Alt`

### Requirement: Week-move control MUST advertise its keys and keep browser Back intact

The record action that moves a record to the adjacent week MUST carry `aria-keyshortcuts` for its combination and MUST show the keys in a shared tooltip from `packages/ui`. Pressing `Alt+←` outside a record MUST NOT be intercepted or prevented, so the browser Back action behaves as usual; on a record the combination keeps its existing move behavior. In an open record panel the combination MUST do what the move action does, except while focus is in a text field.

#### Scenario: Move button shows its shortcut

- **WHEN** the lead opens a record and inspects the move-to-next-week action
- **THEN** the action exposes `aria-keyshortcuts` and its tooltip contains the platform key label

#### Scenario: Alt+Left outside a record is not taken

- **WHEN** focus is outside any record and the user presses `Alt+ArrowLeft`
- **THEN** no record move runs and the key event is not prevented

### Requirement: Week changes MUST be summarized from data the screen already has

For each current-week record whose previous-week predecessor exists, the overview MUST show a short text line describing what changed: workflow status changed (`was: <status>`), a risk appeared or cleared, and text changed. A record carried from last week's next step MUST be compared with that step, so an untouched carry-over shows no line. The line MUST use words, not color alone. The comparison MUST be a pure function with unit tests over data the screen model already holds; when no predecessor or no comparable change exists, no line is rendered.

#### Scenario: Status and text changed since last week

- **GIVEN** a current record carried from last week that was `in_progress`, is now `done`, and has a different text
- **WHEN** the overview renders that record
- **THEN** the record shows a plain-language line that the status changed with the previous status named and that the text changed

#### Scenario: Risk appeared or cleared

- **GIVEN** a current record with a predecessor and a changed risk state
- **WHEN** the overview renders that record
- **THEN** the line says in words that a risk appeared or was cleared

#### Scenario: Untouched carry-over of a next step

- **GIVEN** last week's record had a next step that became this week's planned record
- **WHEN** the lead has not changed it
- **THEN** no change line is rendered for it

#### Scenario: No predecessor or no change

- **WHEN** a current record has no predecessor or nothing comparable changed
- **THEN** no change line is rendered for it

### Requirement: Consecutive entry MUST keep focus and typed text

Saving a record with `Ctrl/⌘+Shift+Enter` MUST move focus to a new empty field of the same week. Text typed in an entry or record editor MUST NOT be lost when the user switches weeks or opens and closes the shortcut dialogs.

#### Scenario: Save and add another keeps typing

- **WHEN** the lead types a record and presses `Ctrl/⌘+Shift+Enter`
- **THEN** the record is saved and focus lands in a new empty entry field for the same week

#### Scenario: Typed text survives week switch and shortcut help

- **GIVEN** the lead has typed text in an entry field without saving it
- **WHEN** they switch the visible week and return, or open and close the shortcut list
- **THEN** the typed text is still there

### Requirement: Keyboard-only path MUST be measured on base and head

A behavioral test MUST add five records across two weeks using only `userEvent` keyboard input and MUST count the key presses it emits. The count MUST be lower than the 133 presses the same path took before quick jump.

#### Scenario: Five records over two weeks without a pointer

- **WHEN** the keyboard-only test adds five records across two weeks
- **THEN** all five records exist in the expected weeks
- **AND** the emitted key-press count is lower than before quick jump
