## MODIFIED Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps`: `Carry from last week`, `Write & plan`, and `Preview & submit`. Step labels, badges, and step copy MUST live only in the typed `ru` and `en` dictionaries, Russian first, never in prototype markup. Each step MUST show its current count or readiness badge in plain language and expose `aria-current="step"` when active. Each step MUST have one primary progression action, while the top-toolbar `Submit` control remains secondary on Steps 1 and 2, hides its floating mobile button on Steps 1 and 2, and navigates to Step 3 when activated without open input. When the immediate predecessor has eligible unfinished items awaiting a placement decision or unanswered prior plans, the overview MUST open on `Carry from last week`; on every other entry — including a week with nothing to carry — it MUST open on `Write & plan` with landing focus preserved on the first `This week` entry input. Switching between steps MUST NOT discard unsaved draft changes and MUST NOT persist a content change as an invisible side effect: navigating away from Step 1 while a destination distribution is unapplied MUST NOT write that distribution, MUST keep the pending selection, and MUST present the Step's one explicit apply control (focus moves to it) instead of applying silently. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and the immediate predecessor contains unfinished items not yet placed in the current draft
- **THEN** the `Report steps` list renders `Carry from last week` as `aria-current="step"`
- **AND** switching to `Write & plan` or `Preview & submit` preserves the live draft state

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and no predecessor item awaits a placement decision or verdict
- **THEN** `Write & plan` is active by default
- **AND** landing focus stays on the first `This week` entry input

#### Scenario: Step navigation never writes carry decisions silently

- **GIVEN** the lead assigned destinations to two items on Step 1 and has not activated the apply control
- **WHEN** the lead activates `Write & plan` in the step navigation
- **THEN** no draft write is issued
- **AND** the pending destinations stay selected and the primary apply control is surfaced with focus

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Carry from last week`, every pending item from the authoritative predecessor or open-work register MUST offer exactly one-press destinations `This week`, `Next week`, and `Pause` as an `aria-pressed` segmented control, with no second column for a new-week status and no separate repeat confirmation. Before any write, the step MUST show a summary tallying the pending items per destination. One explicit apply control MUST then record the whole distribution through the canonical draft save pipeline of the lead's own open editable section in a single save: `This week` places the item in the current week and keeps `carriedOver` set, so it stays unconfirmed until the lead confirms, edits, or records an outcome (base `carry-over-automation`, «Carried work stays unconfirmed until the lead acts on it»); `Next week` is an explicit author plan and clears `carriedOver` as that base requirement states; `Pause` is written only as an explicit canonical paused tuple, prompting for the required pause reason. A visible warning MUST remain rendered next to the apply control until the write completes and MUST state that the previous week's report is kept unchanged and that carried records which were published can later be edited, moved, or closed but not deleted; no Step 1 control MAY promise Undo of the apply. The apply MUST preserve each carried item's `stableId`, skip any item whose `stableId` already has an active occurrence in the chosen target week (deduplication by `stableId` only, never by text similarity), respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`) and the submitted-section guard, and leave the predecessor report unmodified. After applying, Step 1 MUST display a per-record summary with each item's destination pill and MUST NOT re-apply or duplicate rows on revisit, reload, or repeated activation.

#### Scenario: Lead carries multiple unfinished items at once

- **WHEN** the lead marks one item `This week`, one item `Next week`, and one item `Pause` (providing the pause reason) and activates the apply control
- **THEN** all three placements are recorded in one canonical draft save with original `stableId` values
- **AND** the predecessors remain read-only and unchanged
- **AND** the summary shows each record with its destination pill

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

In `Write & plan`, `StatusOverview` MUST display `This week` and `Next week` as adaptive columns inside each reporting unit: side by side on wide viewports and stacked top-to-bottom on narrow viewports, each week rendered with its own distinct header and the real period dates from report data, and each week header acting as a drop target per `lead-overview-week-moves`. Each unit is collapsible by its name control (`aria-expanded`). The unit header MUST NOT carry direct `+ Risk` / `+ Decision` composers; instead each item exposes the flat action row defined by `lead-status-overview-actions` (status circle, week-move arrow, the Pause command, the Continue arrow-with-plus whose command semantics come from `tracked-work-continuation`, and the single-level `···` Details control), which opens the canonical item editor covering the unit, status, stage, priority where editable, development history, the week-move commands, and the entry points that create a unit-level Risk or Decision through the canonical Risks & Decisions dialogs. Risks and Decisions remain section records attached to the record's product — no alarm or risk is stored on the item (`record-status-derivation`). Where a narrow layout hides row-level move or continuation icons, every hidden command MUST remain in the accessibility tree and Tab order or be reachable inside the opened Details control with keyboard and touch. Each unit MUST expose its own entry input under each week column; pressing Enter adds the text (multi-line input splits non-empty trimmed lines into individual items for that unit and week in one draft save, reports how many items were added, and keeps focus ready for further keyboard entry); a single shared input across units and any deferred "sort out later" affordance MUST NOT exist; additional units are selectable only through `Choose product or direction` limited to units assigned to the lead. Clicking item text opens the existing inline text editor, and editing closes by the canonical inline-edit rules of `lead-status-overview-actions`: Enter or a click outside saves the non-empty text through the canonical draft path, Esc cancels and restores the last saved text. While a reversible action with a canonical reverse (such as a pasted batch or a completed week move) is active, an `Undo` control MUST remain reachable and MUST reverse only that action through the canonical write path; the flow MUST NOT present Undo for the Step 1 apply or for anything that would reverse published-record retention. Below the units, items the lead paused MUST appear in a collapsed `On pause` register whose entries return the record to `This week` or `Next week` explicitly.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into the `This week` input of one unit
- **THEN** three separate `This week` items are saved for that unit in one draft write
- **AND** the count of added items is reported and focus stays on the same input

#### Scenario: Lead edits item text in place and undoes from the toolbar

- **WHEN** the lead edits an editable item's text inline and presses Enter
- **THEN** the toolbar `Undo` button becomes available and restores the previous item text when activated

#### Scenario: Near-duplicate text stays a separate item

- **GIVEN** a unit already contains an item with text similar to a pasted line
- **WHEN** the paste is added
- **THEN** both items persist as separate occurrences with distinct identities
- **AND** no merge or deletion by text similarity occurs

#### Scenario: Weeks are columns on a wide screen and stack on a phone

- **WHEN** the lead views `Write & plan` at a wide viewport and then at 375 px
- **THEN** the two week columns render side by side with distinct dated headers at the wide width
- **AND** the same units stack top-to-bottom on the phone with each week header naming its week and dates

#### Scenario: Narrow layout hides row icons without losing them

- **GIVEN** the viewport is too narrow to show the row move and continuation icons
- **WHEN** the lead tabs through an editable item and opens `···` Details
- **THEN** the week-move and continuation commands are operable from the Details control
- **AND** focus returns to the triggering control after closing

#### Scenario: Only assigned units accept input

- **WHEN** the lead opens `Choose product or direction`
- **THEN** only units assigned to this lead are listed
- **AND** no shared free-form input and no unassigned catch-all field is rendered

#### Scenario: Paused work returns to a chosen week

- **GIVEN** the lead paused one record with a reason
- **WHEN** the lead opens the `On pause` register and activates `This week` for that record
- **THEN** the record re-enters `This week` through the canonical draft save path with its identity preserved

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Preview & submit`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering and numbering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. Every carried item still awaiting confirmation MUST be listed with an explicit `Clarify` route that returns to Step 2, opens that item's editor, and clears the unconfirmed marker only through a real canonical update. Submit readiness in Step 3, the `Before you submit` blockers of `lead-overview-responsive-shell`, and the server validation codes MUST use one state: with an open blocker (such as `UNCONFIRMED_CARRIED_ITEM`) the submit control is disabled and names the blocker, and a server rejection is still surfaced even if client state claimed readiness. Returning to `Write & plan` via `Back to edit draft` MUST preserve all draft edits and open input. Triggering submission from Step 3 MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Preview & submit`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions grouped by unit
- **AND** clicking `Back to edit draft` returns to `Write & plan` without losing any edits

#### Scenario: An unconfirmed carried row routes to the record

- **GIVEN** a carried Current item was applied on Step 1 but never updated
- **WHEN** the lead activates its `Clarify` entry in Step 3
- **THEN** Step 2 opens with that item's editor focused
- **AND** the marker clears only after the lead's real edit or canonical confirmation

#### Scenario: Blocked submission shares one readiness state

- **GIVEN** the draft has an open submission blocker
- **WHEN** the lead reaches Step 3
- **THEN** the disabled submit reason matches the `Before you submit` list and the server codes
- **AND** activating any remaining submit path opens the canonical confirmation only when the server accepts the report as submittable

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
