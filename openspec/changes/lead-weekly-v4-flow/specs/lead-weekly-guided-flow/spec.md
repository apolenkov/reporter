## MODIFIED Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps`: `Review last week`, `Write & plan`, and `Review & submit`. The Russian and English step names MUST mean the same thing. Each step MUST show its current count or readiness badge in plain language and expose `aria-current="step"` when active. Each step MUST have one primary progression action, while the top-toolbar `Submit` control remains secondary on Steps 1 and 2 and hides its floating mobile button there. When the immediate predecessor has unfinished items awaiting a placement decision (an item with no stored destination in the lead's open section, as Step 1 defines) or unanswered prior plans, the overview MUST open on `Review last week`; on every other entry — including a week with nothing to carry — it MUST open on `Write & plan` with landing focus preserved on the first `This week` entry input. The address MUST name the open step in a `step` query parameter: choosing a step rewrites it while preserving other parameters, a reload or Back reopens the step it names, and an address that names a step outranks both the default and the step the lead last opened. Switching between steps MUST NOT discard unsaved draft changes and MUST NOT persist a content change as an invisible side effect, and navigating away from Step 1 never writes an unapplied destination distribution. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and the immediate predecessor contains unfinished items that have no stored destination in the lead's open section, or unanswered prior plans
- **THEN** the `Report steps` list renders `Review last week` as `aria-current="step"`
- **AND** switching to `Write & plan` or `Review & submit` preserves the live draft state

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and no predecessor item awaits a placement decision or verdict
- **THEN** `Write & plan` is active by default
- **AND** landing focus stays on the first `This week` entry input

#### Scenario: Blocked Submit leads to the fix list, not to a count

- **WHEN** the lead is on `This and next` and the report has two submission blockers
- **THEN** the header button reads just `Submit` and only the `Review` tab badge shows `2 to fix`
- **AND** the first click opens `Review` and the next click moves focus to the readiness list instead of opening the confirmation dialog

#### Scenario: Readiness is shown on the Review step only

- **WHEN** the lead opens `Last week` or `This and next`
- **THEN** the readiness fix list is absent below the step content
- **AND** opening `Review` shows the fix list between the preview and its actions

#### Scenario: The address returns the lead to the open step

- **GIVEN** the lead works on Step 1, so the address carries `?step=carry`
- **WHEN** the lead reloads the report or follows Back into it
- **THEN** the step the address names opens, and an item that stayed in `This week` still counts as unconfirmed until the lead acts on it
- **AND** an entry without a `step` parameter still opens the step where work waits

#### Scenario: Step navigation never writes carry decisions silently

- **GIVEN** the lead assigned destinations to two items on Step 1 and has not activated the apply control
- **WHEN** the lead activates `Write & plan` in the step navigation and later returns to Step 1
- **THEN** no draft write is issued
- **AND** the pending destinations stay selected and the primary apply control is surfaced with focus

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Review last week`, every eligible unfinished item from the predecessor or open-work register MUST appear in exactly one row, its kind fixed by what the item awaits. Items planned for the selected week that still await their verdict form verdict rows whose controls and instant recording stay exactly as `lead-plan-verdict` defines them; the Step 1 count includes unanswered verdicts. All other items not already stored in the lead's open section, and items that automatic carry-over placed in the selected week and the lead has not confirmed, edited, planned, paused, or closed, are destination rows offering exactly one-press `This week`, `Next week`, and `Pause` destinations as an `aria-pressed` segmented control built from shared `@weeklyreport/ui` controls, with no second status column and no separate repeat confirmation. An unconfirmed carried record MUST show `This week` preselected, and another choice MUST change that same record. Any other item whose `stableId` already appears in the lead's open section in any week (active or resolved) MUST NOT be offered as a destination row. Destination rows the lead can still move MUST offer a per-row mark control and a `Select all` that marks every such row except paused ones; one fixed action row holds the mark, the marked count, and the destinations, visible without hover. A shared decision sets that destination on every marked row and leaves unmarked rows alone; the toolbar Undo reverses the applied batch as one step. In a row's meta line each separator MUST travel with the fact after it, so no separator dangles at a line edge and a period label is never split off alone; both control columns MUST share one right-aligned width with gaps of at least 8 px, and the step hint MUST say a choice takes effect only through the apply. Before any write the step MUST tally the pending destination choices per destination. One explicit apply control MUST then record the distribution through the canonical draft save pipeline in one save, writing only where a choice differs from the stored one: `This week` places an awaiting item as a carried occurrence (`carriedOver` set) and leaves an existing carried occurrence untouched, so it stays unconfirmed until the lead acts on it (base `carry-over-automation`); `Next week` places the item into Next or moves it there through the placement branch of `record-status-derivation` and clears `carriedOver`; `Pause` is written only as the canonical paused tuple, prompting for the required non-blank reason (`item-progress-lifecycle`) with the pause prompt shown at the field; an apply with a missing reason writes nothing, marks the field invalid, and moves focus to it. Moving a paused item MUST preserve its `paused` status and reason — resuming stays a separate action — and pausing a carried record clears `carriedOver`. A visible plain-text warning without `role="alert"` MUST stay rendered next to the apply until the write completes, stating that the previous week is kept unchanged and carried published records can be edited, moved, or closed but not deleted; no Step 1 control MAY promise Undo of the apply. No new stored decision field MAY be introduced. The apply MUST preserve each item's `stableId`, never create a row for a `stableId` already in the section, dedupe by `stableId` only and never by text, respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`) and the submitted-section guard, and leave the predecessor report unmodified; a partial apply and a refused or unconfirmed save behave as their scenarios state.

#### Scenario: The two button sets read as two questions

- **WHEN** last week's rows include both an unanswered prior plan and unfinished work
- **THEN** the prior-plan rows sit under an outcome caption and the carry rows under a destination caption
- **AND** both control columns are right-aligned to the same width

#### Scenario: Pending choices are counted beside Apply

- **WHEN** the lead chooses a destination for one carry row and has not applied
- **THEN** a count beside `Apply` states that one choice waits
- **AND** the count disappears once the choice is applied

#### Scenario: Lead carries multiple unfinished items at once

- **GIVEN** three eligible unfinished items awaiting a decision
- **WHEN** the lead marks one item `This week`, one item `Next week`, and one item `Pause` (providing the pause reason) and activates the apply control
- **THEN** all three placements are recorded in one canonical draft save with original `stableId` values
- **AND** the predecessors remain read-only and unchanged
- **AND** the summary shows each record with its destination pill

#### Scenario: A stored destination is preselected and a repeated choice writes nothing

- **GIVEN** automatic carry-over placed a carried Current occurrence with `stableId` S, and another listed item T awaits a decision
- **WHEN** the lead opens Step 1 and activates the apply control with S unchanged and no choice for T
- **THEN** S shows `This week` preselected and is not counted as awaiting a placement decision, while T is
- **AND** writing nothing for S leaves its `carriedOver` as it was and no draft save is issued

#### Scenario: A record with a plan or a second occurrence is not offered

- **GIVEN** one `stableId` has both an active carried Current occurrence and an active explicit Next occurrence, or its only Current occurrence stores a `nextStepText`
- **WHEN** the lead opens Step 1
- **THEN** no destination row is offered for it and the apply writes nothing

#### Scenario: A carried record is moved without a duplicate

- **GIVEN** automatic carry-over placed an unconfirmed Current occurrence with `stableId` S
- **WHEN** the lead chooses `Next week` for S and activates the apply control
- **THEN** the section holds exactly one occurrence of S, in Next, with `carriedOver` cleared
- **AND** focus moves to the carried summary, which lists S once

#### Scenario: A refused save is not reported as carried

- **GIVEN** the lead applied destinations and the server did not confirm the save
- **WHEN** Step 1 renders
- **THEN** a message names the unsaved records and the carried summary does not list them
- **AND** a successful retry removes the message and moves the records to the summary

#### Scenario: A prior-plan verdict closes its row without the apply

- **GIVEN** Step 1 lists an item planned for the selected week that still awaits its verdict
- **WHEN** the lead activates `Done`, or `Won't do` supplying its reason
- **THEN** the verdict is recorded immediately through the canonical `lead-plan-verdict` path, updating the linked `stableId` occurrence and clearing its unconfirmed marker
- **AND** the pending count drops without the apply and the previous week stays unchanged

#### Scenario: Marked rows receive one shared decision

- **WHEN** the lead marks rows awaiting a destination and activates a destination in the marked-row action row
- **THEN** every marked row shows that destination selected and unmarked rows keep their own choices
- **AND** the marked count updates in place without moving any control
- **AND** the apply writes all pending choices in one draft save that one Undo reverses

#### Scenario: A resolved record is not offered

- **GIVEN** the predecessor's `stableId` has a resolved occurrence in the open section
- **WHEN** Step 1 renders or applies
- **THEN** no row is offered and no second occurrence is created

#### Scenario: Done stored rows stay read-only

- **GIVEN** a stored Current occurrence is `Done`
- **WHEN** Step 1 renders
- **THEN** it appears once in the carried summary as a read-only pill with no write controls

#### Scenario: Paused items stay paused and out of `Select all`

- **GIVEN** a paused predecessor awaits a destination
- **WHEN** the lead activates `Select all` or places it
- **THEN** the mark skips it and placing it keeps `paused` with its stored reason

#### Scenario: A partial apply keeps failed choices

- **GIVEN** a mixed batch has one placeable row and one that cannot be placed
- **WHEN** the lead applies
- **THEN** the written row's choice clears, the failed row keeps its choice, and Step 1 names it with the reason

#### Scenario: Pause validation and warning role

- **WHEN** a pause reason is overlong or invisible-only
- **THEN** the field shows the shared validation error and the warning has no `role="alert"`

#### Scenario: The apply warns visibly and asks nothing twice

- **WHEN** the lead reviews Step 1 before applying
- **THEN** the retention warning and the per-destination summary are visible without activating any control
- **AND** activating the apply performs no second confirmation dialog for the same write

#### Scenario: Repeated or reloaded apply does not duplicate

- **GIVEN** a distribution has already been applied
- **WHEN** the lead reloads the report or re-activates apply
- **THEN** no second active occurrence exists for any carried `stableId` in the same target week
- **AND** no error is raised and the summary remains accurate

#### Scenario: Applied published records keep the retention guard without Undo

- **GIVEN** a carried item's lineage originates in a published period
- **WHEN** the lead applies a placement for it
- **THEN** the item stays editable, movable, or resolvable on Step 2 but cannot be deleted (`PUBLISHED_RECORD_LOCKED`)
- **AND** no Step 1 or summary control presents an Undo of the apply

#### Scenario: Skipping an item is not an implicit status change

- **GIVEN** Step 1 shows an eligible item the lead does not touch
- **WHEN** the lead navigates away without activating apply
- **THEN** no status, placement, or pause change is written for that item

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `Write & plan`, `StatusOverview` MUST display the editable weeks stacked on a narrow viewport — `This week` and `Next week` both visible without week tabs while the section is editable — without the read-only `Last week` section, empty half-row cells or a second header; a submitted or otherwise non-editable section MUST keep its week tabs. The labels and dates follow the labels scenario, and the tabs size to their content. Each reporting unit MUST expose direct `+ Risk` and `+ Decision` actions in the unit header that open the canonical dialogs, and each unit MUST own an entry input under each editable week. Pasting multi-line text into a unit entry field MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. Repeated lines MUST be saved in the same batch. The lead MUST be able to remove only newly added repeats and undo that removal. A blocked or unconfirmed paste MUST retain its source text in the report draft with unload protection. Clicking item text opens the existing inline text editor in place; inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button while a reversible action is active so undo remains reachable after the toast closes.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into the `This week` input of one unit
- **THEN** three separate `This week` items are saved for that unit in one draft write
- **AND** the count of added items is reported and focus stays on the same input

#### Scenario: Lead pastes a line the week already has

- **WHEN** the lead pastes lines and one of them repeats an entry of the same unit and week
- **THEN** one save writes all non-empty lines and the field keeps focus
- **AND** the lead can undo the entire batch or remove only the new duplicates and undo that removal

#### Scenario: The pasted batch cannot be saved

- **WHEN** validation, another open editor or a failed write prevents confirmation
- **THEN** the source text including line breaks remains available after leaving and returning to this report
- **AND** a different report does not show it and removal of the assignment leaves it available for copying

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

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Review & submit`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering and numbering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. Every carried item still awaiting confirmation appears in the list with the `Clarify` (`Уточнить`) routing its scenario describes. Submit readiness in Step 3, the `Before you submit` blockers of `lead-overview-responsive-shell`, and the server validation codes MUST use one state: with an open blocker (such as `UNCONFIRMED_CARRIED_ITEM`) the submit control is disabled and names the blocker. Returning to `Write & plan` via `Back to edit draft` MUST preserve all draft edits and open input. The address `/reporter/report/:reportId/preview` MUST lead to this step for an editable report and to the overview for a submitted section; no separate section-preview screen MUST remain.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Review & submit`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions as text grouped by unit
- **AND** clicking `Back to edit draft` returns to `Write & plan` without losing any edits

#### Scenario: An unconfirmed carried row routes to the record

- **GIVEN** a carried Current item was applied on Step 1 but never updated
- **WHEN** the lead activates its `Clarify` entry in Step 3
- **THEN** Step 2 opens with that item's editor open and the record focused
- **AND** the marker clears only after the lead's real edit or canonical confirmation

#### Scenario: Blocked submission shares one readiness state

- **GIVEN** the draft has an open submission blocker
- **WHEN** the lead reaches Step 3
- **THEN** the disabled submit reason matches the `Before you submit` list and the server codes
- **AND** activating any remaining submit path opens the canonical confirmation only when the server accepts the report as submittable

#### Scenario: The preview address enters Step 3

- **WHEN** the lead opens `/reporter/report/:reportId/preview` for an editable report
- **THEN** the overview opens on `Review & submit` and no second preview screen is rendered
- **AND** for a submitted section the address leads to the read-only overview

## ADDED Requirements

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
