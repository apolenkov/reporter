## MODIFIED Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps` as thin tabs: `Last week`, `This and next`, and `Review` (`Прошлая неделя`, `Эта и следующая`, `Проверка`). The active tab MUST expose `aria-current="step"`. A number MUST be shown on the first tab while positions are unresolved and on the third tab while blockers exist; step descriptions and the other counts MUST remain available as accessible descriptions. No separate step heading bar MUST be rendered for `This and next`. `Last week` MUST offer `Continue to this and next week`; without blockers the green `Submit` action MUST stay on every step, open `Review` from the first two steps and open the confirmation from `Review`; `Review` keeps `Confirm and submit`. Switching between steps MUST NOT discard unsaved draft changes, and a step chosen by its tab or by `Continue` MUST open at its top. When the immediate predecessor has items awaiting a decision or unanswered prior plans, the overview MUST open on `Last week`; otherwise it MUST open on `This and next` with landing focus on the first `This week` entry input when it is inside the first screen. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens the report and the immediate predecessor contains items awaiting a decision
- **THEN** the `Report steps` list renders `Last week` as `aria-current="step"`
- **AND** switching to `This and next` or `Review` preserves the live draft state
- **AND** `Continue` under a long list opens `This and next` at its top, with the first entry input in sight

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens the report and no predecessor item awaits a decision or verdict
- **THEN** `This and next` is active by default
- **AND** landing focus stays on the first `This week` entry input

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

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Last week`, the lead MUST be able to select one or more eligible unfinished items from the predecessor or open-work register, choose `Select all` or `Clear`, and carry the selection into `This week` or `Next week` behind one explicit inline confirmation that clearly explains before saving that carried published items can later be edited, moved, or closed, but not deleted or undone. Batch carry MUST write through the canonical draft save pipeline, preserve each carried item's `stableId`, skip any item whose `stableId` already exists in the selected draft, leave the predecessor report unmodified, and respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`). After carrying, Step 1 MUST display both remaining open items and a separate calm list of carried items showing each item's destination week (`In This week` or `In Next week`). Each open row MUST show the record and one line of its details, with one choice beside it and the rare answers in a row menu; the explanation above the rows MUST be one short paragraph, and the tally MUST be visible once a choice waits to be applied.

#### Scenario: Lead carries multiple unfinished items at once

- **WHEN** the lead selects two unfinished items from last week and confirms `Carry to This week`
- **THEN** both items are added to `This week` with their original `stableId` values in a single draft save
- **AND** the predecessor items remain read-only and cannot be duplicated on repeat carry
- **AND** carried published items respect the published-record retention guard and remain editable, movable, or resolvable on the `This and next` tab

#### Scenario: The two button sets read as two questions

- **WHEN** last week's rows include both an unanswered prior plan and unfinished work
- **THEN** the prior-plan rows sit under an outcome caption and the carry rows under a destination caption
- **AND** both control columns are right-aligned to the same width

#### Scenario: Pending choices are counted beside Apply

- **WHEN** the lead chooses a destination for one carry row and has not applied
- **THEN** a count beside `Apply` states that one choice waits
- **AND** the count disappears once the choice is applied

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Review`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. The preview MUST use the unit cards of `This and next`: a quiet priority, one line of stages with a word only for a stage off its schedule, and no numbering. Returning to `This and next` via `Back to edit draft` MUST preserve all draft edits. Triggering submission from Step 3 MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Review`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions grouped by unit
- **AND** clicking `Back to edit draft` returns to `This and next` without losing any edits
