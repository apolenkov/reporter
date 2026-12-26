## MODIFIED Requirements

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `Write & plan`, `StatusOverview` MUST display the editable weeks stacked on a narrow viewport — `This week` and `Next week` both visible without week tabs while the section is editable — without the read-only `Last week` section, empty half-row cells or a second header; a submitted or otherwise non-editable section MUST keep its week tabs. Week tab labels MUST be the short localized `Last` / `This` / `Next` (`Прошлая` / `Эта` / `Следующая`), period dates MUST omit the year (`28 дек – 3 янв`), and the week tabs MUST size to their content so nothing overflows the frame at 320 px. Each reporting unit MUST expose direct `+ Risk` and `+ Decision` actions in the unit header that open the canonical dialogs, and each unit MUST own an entry input under each editable week. Pasting multi-line text containing line breaks into a unit entry field MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. Clicking item text opens the existing inline text editor in place; inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button while a reversible action is active so undo remains reachable after the toast closes. Navigating to a record by its link and opening its editor panel MUST work in the stacked narrow layout as well as in the wide layout.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into the `This week` input of one unit
- **THEN** three separate `This week` items are saved for that unit in one draft write
- **AND** the count of added items is reported and focus stays on the same input

#### Scenario: Lead edits item text in place and undoes from the toolbar

- **WHEN** the lead edits an editable item's text inline and presses Enter
- **THEN** the toolbar `Undo` button becomes available and restores the previous item text when activated

#### Scenario: Narrow editable Step 2 stacks the weeks without tabs

- **WHEN** the lead views `Write & plan` on a narrow viewport while the section is editable
- **THEN** `This week` and `Next week` are both visible, one below the other, and no week tablist is rendered
- **AND** jumping to a record and opening its panel works in that stacked layout
- **AND** changing width or editability keeps the same tree so typed text, an open editor and collapsed blocks survive

#### Scenario: A submitted or read-only section keeps its week tabs

- **WHEN** a submitted or otherwise non-editable section renders on a narrow viewport
- **THEN** the week tabs remain, with short labels and year-less dates, sized to their content
- **AND** nothing overflows the week-tab frame at 320 px

#### Scenario: Week labels and dates are short and year-less

- **WHEN** the narrow week tabs or stacked week headers render
- **THEN** the labels read `Last` / `This` / `Next` (`Прошлая` / `Эта` / `Следующая`)
- **AND** the period range omits the year

#### Scenario: Editing becomes unavailable on the week page

- **WHEN** a narrow week page changes from editable to submitted
- **THEN** the read-only weeks use the short week tabs
