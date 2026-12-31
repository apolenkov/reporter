# lead-weekly-guided-flow Specification

## Purpose

Provide an editable three-step guided workflow on `LeadStatusOverview` for the weekly report: reviewing last week, writing and planning focused stacked week sections with multi-line paste and persistent Undo, and a read-only Head preview before submission. The Step 1 selective batch carry-over list lives in `guided-batch-carry-over`.

## Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps` as thin tabs: `Last week`, `This and next`, and `Review` (`Прошлая неделя`, `Эта и следующая`, `Проверка`). The active tab MUST expose `aria-current="step"`. A number MUST be shown on the first tab while positions are unresolved and on the third tab while blockers exist; step descriptions and the other counts MUST remain available as accessible descriptions. No separate step heading bar MUST be rendered for `This and next`. `Last week` MUST offer `Continue to this and next week`. On `This and next`, the shared action MUST show `Next → Review` (`Далее → Проверка`) even with blockers. It MUST open `Review` and focus the first blocker if present. On `Review`, the desktop header MUST show `What to fix` (`Что исправить`) when blocked and `Submit` otherwise. The pinned phone bar MUST show `Submit report` on `Review`. The action MUST show no count. With blockers, each press MUST focus the first blocker without scrolling if already visible. The Review badge and summary MUST count the same blockers. When the lead presses this action on `Review`, it MUST open confirmation only if there are no blockers and all edits are saved. Ordinary typing and saving MUST preserve the current step's label and counts. A failed save MUST add one blocker. Switching between steps MUST NOT discard unsaved draft changes, and a step chosen by its tab or by `Continue` MUST open at its top. When the immediate predecessor has items awaiting a decision or unanswered prior plans, the overview MUST open on `Last week`; otherwise it MUST open on `This and next` with landing focus on the first `This week` entry input when it is inside the first screen. Read-only and submitted reports MUST NOT render the editable step flow.

The address MUST retain the chosen step in the `step` parameter without dropping other parameters. A named step takes precedence over the default and the last visited step. Reload and Back MUST restore it.

#### Scenario: Next opens the fix list for a blocked report

- **WHEN** the lead is on `This and next` and the report has two submission blockers
- **THEN** the header or phone bar shows `Next → Review` without a number and the Review tab shows two blockers
- **AND** pressing it opens Review and focuses the first blocker
- **AND** the desktop header shows a secondary `What to fix` button as wide as `Submit`
- **AND** in both themes the enabled button uses primary text and border on a card surface, a tinted hover background and a visible focus ring, with at least 4.5:1 text and 3:1 border contrast
- **AND** each press on Review keeps the first blocker focused without scrolling if it is visible

#### Scenario: Repeated presses keep a visible fix in place

- **WHEN** a lead presses the sticky `What to fix` action while the first fix is fully visible on Review
- **THEN** the fix MUST receive focus without moving by more than one CSS pixel on any press
- **AND** a fix outside the visible area MUST be revealed fully once and stay in place on further presses

#### Scenario: Ordinary edits and saves keep the completion label stable

- **WHEN** a lead types in a ready report or a draft save is pending
- **THEN** the current step's action label stays in place and neither the Review badge nor its summary counts input or saving as a fix
- **AND** confirmation remains unavailable until the edit and save finish
- **AND** during an online save with no blockers, the same status line shows `Saving changes…` and returns to the ready message after success without shifting the content below
- **AND** at 360 CSS pixels the localized offline notice fits the same reserved space without moving the list
- **AND** a failed save adds one blocker and changes the desktop action on `Review` to `What to fix`

#### Scenario: Readiness is shown on the Review step only

- **WHEN** the lead opens `Last week` or `This and next`
- **THEN** the readiness fix list is absent below the step content
- **AND** opening `Review` shows the fix list below the preview on desktop and above it on a phone

#### Scenario: The address returns the lead to the open step

- **GIVEN** the lead works on Step 1, so the address carries `?step=carry`
- **WHEN** the lead reloads the report or follows Back into it
- **THEN** the step the address names opens, and an item that stayed in `This week` still counts as unconfirmed until the lead acts on it
- **AND** an entry without a `step` parameter still opens the step where work waits

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens the report and the immediate predecessor contains items awaiting a decision
- **THEN** the `Report steps` list renders `Last week` as `aria-current="step"`
- **AND** switching to `This and next` or `Review` preserves the live draft state
- **AND** `Continue` under a long list opens `This and next` at its top, with the first entry input in sight

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens the report and no predecessor item awaits a decision or verdict
- **THEN** `This and next` is active by default
- **AND** landing focus stays on the first `This week` entry input

#### Scenario: A reload after the apply does not reopen Step 1

- **GIVEN** the lead applied a distribution so that every listed predecessor item has a stored destination and no unanswered prior plans remain
- **WHEN** the lead reloads the report without a named step
- **THEN** `This and next` is active by default and Step 1 is not forced open
- **AND** an item that stayed in `This week` still counts as unconfirmed until the lead acts on it

#### Scenario: Step navigation never writes carry decisions silently

- **GIVEN** the lead assigned destinations to two items on Step 1 and has not activated the apply control
- **WHEN** the lead activates `This and next` in the step navigation and later returns to Step 1
- **THEN** no draft write is issued
- **AND** the pending destinations stay selected and the primary apply control is surfaced with focus

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `This and next`, `StatusOverview` MUST display the editable weeks stacked on a narrow viewport — `This week` and `Next week` both visible without week tabs while the section is editable — without the read-only `Last week` section, empty half-row cells or a second header. On the week page, submitted and other read-only sections MUST also stack the weeks on narrow screens. Period dates MUST omit the year (`28 дек – 3 янв`). Each reporting unit MUST expose direct `+ Risk` and `+ Decision` actions in the unit header that open the canonical dialogs, and each unit MUST own an entry input under each editable week. Pasting multi-line text containing line breaks into a unit entry field MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. All repeats, including earlier lines in the same batch, MUST be saved. Compare within the unit and week ignoring case and repeated spaces. The field MUST show added and repeated counts and offer Undo and Remove duplicates. Removal MUST affect only newly pasted repeats and be reversible. A blocked, rejected or unconfirmed paste MUST retain the original text in the scoped entry draft with unload protection. Clicking item text opens the existing inline text editor in place; inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button after the toast closes unless the field itself offers Undo. In that case neither the header nor the toast may duplicate it. Navigating to a record by its link and opening its editor panel MUST work in the stacked narrow layout as well as in the wide layout.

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

- **WHEN** a submitted or otherwise non-editable week page renders on a narrow viewport
- **THEN** its weeks remain stacked without a week tablist

#### Scenario: Week labels and dates are short and year-less

- **WHEN** the week page renders column headings
- **THEN** the headings use `Last week` / `This week` / `Next week` (`Прошлая неделя` / `Эта неделя` / `Следующая неделя`) for the weeks shown
- **AND** the period range omits the year

#### Scenario: Weekly record tools leave text and status in place

- **WHEN** a lead hovers or focuses a weekly record with a precise pointer or keyboard
- **THEN** the available edit, move, discussion, history and delete actions appear above the record
- **AND** the title keeps its inset and wrapping, the status stays in place and history opens on demand
- **AND** touch interaction does not require hover

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Review`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. The preview MUST use the unit cards of `This and next`: a quiet priority, one line of stages with a word only for a stage off its schedule, and no numbering. Returning via the `This and next` tab MUST preserve all draft edits. The shared header or pinned phone bar MUST provide the only submission action. The preview MUST NOT repeat the submission or return controls below the report. Once there are no blockers and all edits are saved, triggering submission from Step 3 MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Review`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions grouped by unit
- **AND** selecting the `This and next` tab returns to editing without losing any edits

#### Scenario: Preview preserves the live review state

- **WHEN** the lead reviews a draft with risks, decisions and unconfirmed carried items
- **THEN** risks and decisions appear as text and each unconfirmed item offers `Clarify`
- **AND** returning to edit preserves open input

#### Scenario: An unconfirmed carried row routes to the record

- **GIVEN** a carried Current item was applied on Step 1 but never updated
- **WHEN** the lead activates its `Clarify` entry in Step 3
- **THEN** Step 2 opens with that item's editor open and the record focused
- **AND** the marker clears only after the lead's real edit or canonical confirmation

#### Scenario: Blocked submission shares one readiness state

- **GIVEN** the draft has an open submission blocker
- **WHEN** the lead reaches Step 3
- **THEN** the shared action focuses the first item in `Fix before submitting` and the list matches the server codes
- **AND** no submit path bypasses the blocker

#### Scenario: The server rejects a draft that passed client checks

- **GIVEN** the client reports that the draft is ready and the lead confirms submission
- **WHEN** the server rejects the submission for the current draft
- **THEN** the lead MUST see the localized error or the conflict notice for a version conflict
- **AND** the client MUST NOT mark the draft as submitted

#### Scenario: The preview address enters Step 3

- **WHEN** the lead opens `/reporter/report/:reportId/preview` for an editable report
- **THEN** the overview opens on `Review` and no second preview screen is rendered
- **AND** for a submitted section the address leads to the read-only overview

### Requirement: The guided weekly flow MUST reuse canonical product guarantees

The guided weekly flow MUST be composed from the existing canonical surfaces and write paths, not from prototype markup: typed `ru`/`en` dictionary copy (Russian first) for every string; the canonical draft save and autosave (`DraftPatch`, optimistic section version, offline-pause announcement) for every mutation; the canonical item editor and Risks & Decisions dialogs; and the canonical role gates so a lead edits only their own editable section and a submitted, locked, historical, or foreign record renders no write control. The Step 3 preview MUST match the Head projection, including item order by `priorityRank` then `stableId` and unit grouping. After a reload, crash, or lost connection, the flow MUST recover to the last server-confirmed state per `lead-overview-week-moves` convergence rules without silently dropping typed input, and MUST re-synchronize rather than overwrite newer server data on a stale-version rejection.

#### Scenario: Draft survives reload

- **WHEN** the lead adds items on Step 2, reloads the page, and returns to the report
- **THEN** the autosaved items are present from the server read
- **AND** no locally fabricated state remains

#### Scenario: A stale tab cannot overwrite newer data

- **GIVEN** the same draft is open in two tabs and one tab advanced the section version
- **WHEN** the other tab saves any guided-flow change
- **THEN** the canonical version conflict is reported, the stale card reverts to server state, and the flow re-synchronizes

#### Scenario: Foreign and submitted data stay unwritable in every step

- **WHEN** any step renders a submitted, locked, historical, or foreign record
- **THEN** no guided-flow control exposes it for edit, move, pause, continuation, or submission
- **AND** its content never appears in a client payload for another author's section
