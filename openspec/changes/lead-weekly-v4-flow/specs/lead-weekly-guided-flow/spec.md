## MODIFIED Requirements

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `This and next`, `StatusOverview` MUST display the editable weeks stacked on a narrow viewport — `This week` and `Next week` both visible without week tabs while the section is editable — without the read-only `Last week` section, empty half-row cells or a second header; a submitted or otherwise non-editable section MUST keep its week tabs. Week tab labels MUST be the short localized `Last` / `This` / `Next` (`Прошлая` / `Эта` / `Следующая`), period dates MUST omit the year (`28 дек – 3 янв`), and the week tabs MUST size to their content so nothing overflows the frame at 320 px. Each reporting unit MUST expose direct `+ Risk` and `+ Decision` actions in the unit header that open the canonical dialogs, and each unit MUST own an entry input under each editable week. Pasting multi-line text containing line breaks into a unit entry field MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. All repeats, including earlier lines in the same batch, MUST be saved. Compare within the unit and week ignoring case and repeated spaces. The field MUST show added and repeated counts and offer Undo and Remove duplicates. Removal MUST affect only newly pasted repeats and be reversible. A blocked, rejected or unconfirmed paste MUST retain the original text in the scoped entry draft with unload protection. Clicking item text opens the existing inline text editor in place; inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button after the toast closes unless the field itself offers Undo. In that case neither the header nor the toast may duplicate it. Navigating to a record by its link and opening its editor panel MUST work in the stacked narrow layout as well as in the wide layout.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into the `This week` input of one unit
- **THEN** three separate `This week` items are saved for that unit in one draft write
- **AND** the count of added items is reported and focus stays on the same input

#### Scenario: Lead pastes a line the week already has

- **WHEN** the lead pastes lines and one of them repeats an entry of the same unit and week
- **THEN** one save writes all non-empty lines and the field keeps focus
- **AND** the lead can undo the entire batch or remove only the new duplicates and undo that removal

#### Scenario: An active editor blocks a batch action

- **WHEN** the lead chooses Undo or Remove duplicates while another editor prevents the change
- **THEN** the field MUST retain the counts and both actions so the lead can retry
- **AND** the editor keeps focus and its unsaved text, and no batch change is written

#### Scenario: The pasted batch cannot be saved

- **WHEN** validation, another open editor or a failed write prevents confirmation
- **THEN** the source text including line breaks remains available after leaving and returning to this report
- **AND** a different report does not show it and removal of the assignment leaves it available for copying

#### Scenario: Lead edits item text in place and undoes from the toolbar

- **WHEN** the lead edits an editable item's text inline and presses Enter
- **THEN** the toolbar `Undo` button becomes available and restores the previous item text when activated

#### Scenario: Narrow editable Step 2 stacks the weeks without tabs

- **WHEN** the lead views `This and next` on a narrow viewport while the section is editable
- **THEN** `This week` and `Next week` are both visible, one below the other, and no week tablist is rendered
- **AND** jumping to a record and opening its panel works in that stacked layout
- **AND** changing width or editability keeps the same tree so typed text, an open editor and collapsed blocks survive

#### Scenario: Week layout on a submitted or read-only page

- **WHEN** a submitted or otherwise non-editable section renders on a narrow viewport
- **THEN** the week tabs remain, with short labels and year-less dates, sized to their content
- **AND** nothing overflows the week-tab frame at 320 px

#### Scenario: Week labels and dates are short and year-less

- **WHEN** the narrow week tabs or stacked week headers render
- **THEN** the labels read `Last` / `This` / `Next` (`Прошлая` / `Эта` / `Следующая`)
- **AND** the period range omits the year

#### Scenario: Weekly record tools leave text and status in place

- **WHEN** a lead hovers or focuses a weekly record with a precise pointer or keyboard
- **THEN** the available edit, move, discussion, history and delete actions appear above the record
- **AND** the title keeps its inset and wrapping, the status stays in place and history opens on demand
- **AND** touch interaction does not require hover

#### Scenario: Editing becomes unavailable on the week page

- **WHEN** a narrow week page changes from editable to submitted
- **THEN** the read-only weeks use the short week tabs

### Requirement: Shared stage selection

The lead item, risk and decision editors MUST use the same wrapping stage grid with named icons and pressed states.

#### Scenario: Select a stage on a narrow screen

- **WHEN** a lead selects a stage at 360 px
- **THEN** the icon and name stay together and the button exposes its selection through its border, background and accessible pressed state

### Requirement: Modal risk and decision editing

Adding or editing a risk or decision MUST keep card heights unchanged and open a shared modal with initial text focus, wrapped stages and trailing Cancel and Save actions.

#### Scenario: Switch record kind and dismiss

- **WHEN** the lead switches between risk and decision and returns
- **THEN** common and kind-specific inputs survive, and dismissal asks once before discarding unsaved input

### Requirement: One record editor

The lead MUST edit an existing item in a single centred dialog that shows every field at once, with no details toggle: the text, the next step, the stages, the status, the active week, the parent and the Priority checkbox. The derived next step MUST edit only its own text. Cancelling after any change, a week change included, MUST ask before discarding.

#### Scenario: Change a draft and cancel

- **WHEN** a lead opens a record, changes its week or a field and cancels
- **THEN** the lead is asked before the change is discarded

#### Scenario: Cancel without a change

- **WHEN** a lead opens a record and cancels without changing it
- **THEN** the dialog closes at once

### Requirement: Distinguish invalid input from a version conflict

A lead MUST retain typed text after a refused save. The editor MUST reject a next step for a completed item before dispatch. Reconciliation alone MUST NOT be described as another edit.

#### Scenario: Another tab saves first

- **WHEN** all copies of a save receive a version conflict
- **THEN** the lead can copy the draft and open the latest revision without sending a compensating write
