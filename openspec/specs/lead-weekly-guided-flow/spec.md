# lead-weekly-guided-flow Specification

## Purpose

Provide an editable three-step guided workflow on `LeadStatusOverview` for batch carry-over from last week, focused stacked numbered week sections (`This week` then `Next week`) with direct inline risk/decision capture, multi-line paste, and persistent undo, and a read-only Head preview before submission.

## Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps` as thin tabs: `Last week`, `This and next`, and `Review`. The number of unresolved carry rows shows on the first tab and the number of submission blockers on the third; the Review summary uses the same count. Each active tab MUST expose `aria-current="step"`. `Last week` MUST offer `Continue to this and next week`; the completion button MUST show `What to fix` while blocked and green `Submit` otherwise. With no blockers it opens Review from the first two steps and confirmation from Review when saving is complete. Review keeps `Confirm and submit`. Switching between steps MUST NOT discard unsaved draft changes, and a step chosen by its tab or by `Continue` MUST open at its top. When the immediate predecessor has items awaiting a decision or unanswered prior plans, the overview MUST open on `Last week`; otherwise it MUST open on `This and next` with landing focus on the first `This week` entry input when it is inside the first screen. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Blocked Submit leads to the fix list, not to a count

- **WHEN** the lead is on `This and next` and the report has two submission blockers
- **THEN** the header or phone bar shows a secondary `What to fix` button without a number, as wide as `Submit`, and the Review tab shows two blockers
- **AND** each press opens or stays on Review and focuses the first blocker without scrolling if it is visible

#### Scenario: Ordinary edits and saves keep the completion label stable

- **WHEN** a lead types in a ready report or a draft save is pending
- **THEN** the green `Submit` label stays in place and neither the Review badge nor its summary counts input or saving as a fix
- **AND** confirmation remains unavailable until the edit and save finish
- **AND** a failed save adds one blocker and changes the action to `What to fix`

#### Scenario: Readiness is shown on the Review step only

- **WHEN** the lead opens `Last week` or `This and next`
- **THEN** the readiness fix list is absent below the step content
- **AND** opening `Review` shows the fix list between the preview and its actions

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and the immediate predecessor contains unfinished items not yet in the current draft
- **THEN** the `Report steps` list renders `Last week` as `aria-current="step"`
- **AND** switching to `This and next` or `Review` preserves the live draft state

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and no predecessor items await carry-over or verdict
- **THEN** `This and next` is active by default
- **AND** landing focus stays on the first `This week` entry input

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Last week`, the lead MUST be able to select one or more eligible unfinished items from the predecessor or open-work register, choose `Select all` or `Clear`, and carry the selection into `This week` or `Next week` behind one explicit inline confirmation that clearly explains before saving that carried published items can later be edited, moved, or closed, but not deleted or undone. Batch carry MUST write through the canonical draft save pipeline, preserve each carried item's `stableId`, skip any item whose `stableId` already exists in the selected draft, leave the predecessor report unmodified, and respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`). After carrying, `Last week` MUST display both remaining open items and a separate calm list of carried items showing each item's destination week (`In This week` or `In Next week`).

Rows that answer what became of a prior plan and rows that choose where an unfinished item is carried answer different questions, so they MUST render as two groups, each under its own caption, and the two button sets MUST NOT read as one broken control; both control columns MUST share one right-aligned width so neighbouring rows line up, with gaps of at least 8 px. A visible count beside `Apply` MUST state how many choices wait to be applied, and the step hint MUST say a choice takes effect only through `Apply`. In a row's meta line each separator MUST travel with the fact after it, so no separator dangles at a line edge and a period label is never split off alone.

#### Scenario: The two button sets read as two questions

- **WHEN** last week's rows include both an unanswered prior plan and unfinished work
- **THEN** the prior-plan rows sit under an outcome caption and the carry rows under a destination caption
- **AND** both control columns are right-aligned to the same width

#### Scenario: Pending choices are counted beside Apply

- **WHEN** the lead chooses a destination for one carry row and has not applied
- **THEN** a count beside `Apply` states that one choice waits
- **AND** the count disappears once the choice is applied

#### Scenario: Lead carries multiple unfinished items at once

- **WHEN** the lead selects two unfinished items from last week and confirms `Carry to This week`
- **THEN** both items are added to `This week` with their original `stableId` values in a single draft save
- **AND** the predecessor items remain read-only and cannot be duplicated on repeat carry
- **AND** carried published items respect the published-record retention guard and remain editable, movable, or resolvable on `This and next`

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `This and next`, `StatusOverview` MUST display `This week` and `Next week` as stacked vertical numbered week sections inside each reporting unit without the read-only `Last week` section or empty half-row cells, and expose direct `+ Risk` and `+ Decision` actions in the unit header that open a compact composer and display saved unit records immediately beneath the header. Pasting multi-line text containing line breaks into a quick-entry textarea MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. All lines, including repeats of the same unit and week or an earlier pasted line (ignoring case and repeated spaces), MUST be saved immediately. For repeats the same field MUST show the added and repeated counts with Remove duplicates and Undo. Removal MUST affect only newly pasted repeated rows and MUST itself be reversible. If a write is blocked, rejected or unconfirmed, the original text MUST remain in the existing scoped entry draft with unload protection. Inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button while a reversible action is active outside the field so undo remains reachable after the toast closes. When the field offers Undo, the header and toast MUST NOT duplicate it.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into `+ What happened this week`
- **THEN** three separate `This week` items are saved in one draft write
- **AND** the persistent toolbar `Undo` button reverses the pasted batch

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

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Review`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside the readiness fix list, which MUST appear on this step only, ordering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. Returning to `This and next` via `Back to edit draft` MUST preserve all draft edits. Triggering submission from `Review` MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Review`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions grouped by unit
- **AND** clicking `Back to edit draft` returns to `This and next` without losing any edits
