# lead-weekly-guided-flow Specification

## Purpose

Provide an editable three-step guided workflow on `LeadStatusOverview` for the weekly report: reviewing last week, writing and planning focused stacked week sections with multi-line paste and persistent Undo, and a read-only Head preview before submission. The Step 1 selective batch carry-over list lives in `guided-batch-carry-over`.

## Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps`: `Review last week`, `Write & plan`, and `Review & submit`. The Russian and English step names MUST mean the same thing (`Разобрать прошлую неделю`, `Записать и запланировать`, `Проверить и отправить`). Each step MUST show its current count or readiness badge in plain language and expose `aria-current="step"` when active. Each step MUST have one primary progression action, while the top-toolbar `Submit` control remains secondary on Steps 1 and 2, hides its floating mobile button there, and navigates to Step 3 when activated without open input. When the immediate predecessor has unfinished items awaiting a placement decision (an item with no stored destination in the lead's open section, as Step 1 defines) or unanswered prior plans, the overview MUST open on `Review last week`; on every other entry — including a week with nothing to carry and a reload after a complete apply — it MUST open on `Write & plan` with landing focus preserved on the first `This week` entry input. Switching between steps MUST NOT discard unsaved draft changes and MUST NOT persist a content change as an invisible side effect: navigating away from Step 1 with an unapplied destination distribution keeps it pending, unwritten, and surfaces the apply control focused when the lead returns. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and the immediate predecessor contains unfinished items that have no stored destination in the lead's open section, or unanswered prior plans
- **THEN** the `Report steps` list renders `Review last week` as `aria-current="step"`
- **AND** switching to `Write & plan` or `Review & submit` preserves the live draft state

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and no predecessor item awaits a placement decision or verdict
- **THEN** `Write & plan` is active by default
- **AND** landing focus stays on the first `This week` entry input

#### Scenario: A reload after the apply does not reopen Step 1

- **GIVEN** the lead applied a distribution so that every listed predecessor item has a stored destination and no unanswered prior plans remain
- **WHEN** the lead reloads the report
- **THEN** `Write & plan` is active by default and Step 1 is not forced open
- **AND** an item that stayed in `This week` still counts as unconfirmed until the lead acts on it

#### Scenario: Step navigation never writes carry decisions silently

- **GIVEN** the lead assigned destinations to two items on Step 1 and has not activated the apply control
- **WHEN** the lead activates `Write & plan` in the step navigation and later returns to Step 1
- **THEN** no draft write is issued
- **AND** the pending destinations stay selected and the primary apply control is surfaced with focus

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

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Review & submit`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering and numbering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. Risks and Decisions MUST be visible by their text, not only as a count. Every carried item still awaiting confirmation MUST be listed with an explicit `Clarify` (`Уточнить`) control that routes back to Step 2 opening that item's editor and focusing that record; the marker MUST clear only through a real canonical update. Submit readiness in Step 3, the `Before you submit` blockers of `lead-overview-responsive-shell`, and the server validation codes MUST use one state: with an open blocker (such as `UNCONFIRMED_CARRIED_ITEM`) the submit control is disabled and names the blocker, and a server rejection is still surfaced even if client state claimed readiness. Returning to `Write & plan` via `Back to edit draft` MUST preserve all draft edits and open input. Triggering submission from Step 3 MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission. The address `/reporter/report/:reportId/preview` MUST lead to this step for an editable report and to the overview for a submitted section; no separate section-preview screen MUST remain.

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
