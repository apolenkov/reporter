# guided-batch-carry-over Specification

## Purpose

Let the lead carry eligible unfinished work from last week forward selectively in the guided flow’s review step: one row per item, its kind fixed by what the item awaits, verdict-aware selection, and no duplicates against what automatic carry-over already materialized.

## Requirements

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Last week`, every eligible unfinished item from the predecessor or open-work register MUST appear in exactly one row, its kind fixed by what the item awaits. Items planned for the selected week that still await a verdict form verdict rows. On Step 1 the compact verdict controls MUST show `Done`, `In progress`, and `Next week` as buttons. The row menu MUST offer `Paused…` and `Won’t do…`, each requiring a reason. Once the lead chooses a verdict and provides any required reason, the system MUST record it exactly once through the canonical `lead-plan-verdict` path without waiting for `Apply`. The Step 1 count MUST include unanswered verdicts.

All other items not already stored in the lead's open section, and items that automatic carry-over placed in the selected week and the lead has not confirmed, edited, planned, paused, or closed, are destination rows. The destination selector MUST offer exactly three one-press choices (`This week`, `Next week`, and `Pause`) in an `aria-pressed` segmented control built from shared UI controls, with no second status column and no separate repeat confirmation. An unconfirmed carried record MUST show `This week` preselected, and another choice MUST change that same record. Any other item whose `stableId` already appears in the lead's open section in any week (active or resolved) MUST NOT be offered as a destination row, and the apply MUST NOT create another occurrence for it. A record appears either as a destination row or once in the carried summary with its destination pill, never in both; done and resolved records are not offered. No new stored decision field MAY be introduced. The lead MUST be able to mark individual destination rows or use `Select all` to toggle all eligible destination rows, including paused items. The action row MUST keep the marked count and destination controls visible. A shared decision changes only marked rows. Apply MUST NOT offer Undo. Undo remains available for pasted entries and manual text edits. Before any write the step MUST tally the pending destination choices per destination. One explicit apply control MUST then record the distribution through the canonical draft save pipeline of the lead's own editable section in one save, writing only where a choice differs from the stored one: `This week` places an awaiting item as a carried occurrence (`carriedOver` set) and leaves an existing carried occurrence untouched, so it stays unconfirmed until the lead confirms, edits, or records an outcome (base `carry-over-automation`, «Carried work stays unconfirmed until the lead acts on it»); `Next week` places the item into Next or moves it there through the placement branch of `record-status-derivation` and clears `carriedOver`; `Pause` is written only as the canonical paused tuple, prompting for the required non-blank reason (`item-progress-lifecycle`) with the same length and invisible-character validation as the existing pause prompt shown at the field; an apply with a missing reason writes nothing, marks the field invalid, and moves focus to it. Moving a paused item MUST preserve its `paused` status and reason — resuming stays a separate action — and pausing a carried record clears `carriedOver`. A visible warning MUST stay rendered next to the apply until the write completes as plain text without `role="alert"`, stating that the previous week's report is kept unchanged and carried published records can later be edited, moved, or closed but not deleted; no Step 1 control MAY promise Undo of the apply. The apply MUST preserve each item's `stableId`, never create a row for a `stableId` already in the section, dedupe by `stableId` only and never by text, respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`) and the submitted-section guard, and leave the predecessor report unmodified. A partial apply MUST name failed rows and why, keeping their choices and clearing only written rows' choices. Until the server confirms the save, Step 1 MUST NOT list its rows as carried; a refused or lost save MUST name the unsaved rows in a message that stays on Step 1 until a save succeeds. After a confirmed apply focus moves to the carried summary. Afterwards Step 1 MUST show a per-record summary with each destination pill read from stored state exactly once and MUST NOT re-apply or duplicate rows on revisit, reload, or repeated activation.

Each open row MUST show the record and its details, which may wrap. The explanation above the rows MUST be one short paragraph. The tally MUST be visible once a destination choice waits to be applied.

Rows that answer what became of a prior plan and rows that choose where an unfinished item is carried answer different questions, so they MUST render as two groups, each under its own caption, and the two button sets MUST NOT read as one broken control; both control columns MUST share one right-aligned width so neighbouring rows line up, with gaps of at least 8 px. A visible count beside `Apply` MUST state how many choices wait to be applied, and the step hint MUST say a choice takes effect only through `Apply`. In a row's meta line each separator MUST travel with the fact after it, so no separator dangles at a line edge and a period label is never split off alone.

#### Scenario: The two button sets read as two questions

- **WHEN** last week's rows include both an unanswered prior plan and unfinished work
- **THEN** the prior-plan rows sit under an outcome caption and the carry rows under a destination caption
- **AND** both control columns are right-aligned to the same width

#### Scenario: Pending choices are counted beside Apply

- **WHEN** the lead chooses a destination for one carry row and has not applied
- **THEN** a count beside `Apply` states that one choice waits
- **AND** the count disappears once the choice is applied

#### Scenario: Marked rows receive one shared decision

- **WHEN** the lead marks rows awaiting a destination and activates a destination in the marked-row action row
- **THEN** every marked row shows that destination selected and unmarked rows keep their own choices
- **AND** the marked count updates in place without moving any control
- **AND** Apply writes all pending choices in one draft save without offering Undo

#### Scenario: Lead carries multiple unfinished items at once

- **WHEN** the lead chooses `This week` for two unfinished items from last week and confirms with `Apply`
- **THEN** both items are added to `This week` with their original `stableId` values in a single draft save
- **AND** the predecessor items remain read-only and cannot be duplicated on repeat carry
- **AND** carried published items respect the published-record retention guard and remain editable, movable, or resolvable on the `This and next` tab

#### Scenario: Lead distributes items across three destinations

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
- **WHEN** the lead presses `Done` or chooses `Won’t do…` from the row menu and supplies a reason
- **THEN** the verdict is recorded immediately through the canonical `lead-plan-verdict` path, updating the linked `stableId` occurrence and clearing its unconfirmed marker
- **AND** the pending count drops without the apply and the previous week stays unchanged

#### Scenario: The quick This week choice fills only undecided rows

- **WHEN** the lead marks only the undecided non-paused rows and chooses `This week` for them
- **THEN** every undecided eligible non-paused row without a manual choice shows `This week` selected and its pending tally count includes it
- **AND** manually chosen `Next week` or `Pause` rows, paused rows and stored records are not rewritten

#### Scenario: A resolved record is not offered

- **GIVEN** the predecessor's `stableId` has a resolved occurrence in the open section
- **WHEN** Step 1 renders or applies
- **THEN** no row is offered and no second occurrence is created

#### Scenario: Done stored rows stay read-only

- **GIVEN** a stored Current occurrence is `Done`
- **WHEN** Step 1 renders
- **THEN** it appears once in the carried summary as a read-only pill with no write controls

#### Scenario: Selecting paused items does not resume them

- **GIVEN** a paused predecessor awaits a destination
- **WHEN** the lead activates `Select all`
- **THEN** the paused row is marked along with every other eligible destination row
- **AND** activating `Select all` again clears all marks
- **AND** placing the item in either week preserves its `paused` status and stored reason until a separate resume action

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
