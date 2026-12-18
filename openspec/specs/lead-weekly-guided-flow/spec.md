# lead-weekly-guided-flow Specification

## Purpose

Provide an editable three-step guided workflow on `LeadStatusOverview` for batch carry-over from last week, focused stacked numbered week sections (`This week` then `Next week`) with direct inline risk/decision capture, multi-line paste, and persistent undo, and a read-only Head preview before submission.

## Requirements

### Requirement: Editable Lead Overview MUST present three interactive workflow steps

On an editable `/reporter/report/:reportId` overview, `LeadStatusOverviewContent` MUST present an interactive three-step navigation list labelled `Report steps`: `Carry from last week`, `Write & plan`, and `Preview & submit`. Each step MUST show its current count or readiness badge in plain language (`N open` / `N carried` / `All handled` on Step 1, `N this week · M planned` on Step 2, `N to fix` / `Ready` on Step 3) and expose `aria-current="step"` when active. Each step MUST have one primary progression action (`Continue to Step 2: Write & plan`, `Continue to Step 3: Preview & submit`, and `Confirm and submit`), while the top toolbar `Submit` control remains secondary on Steps 1 and 2, hides its floating mobile button on Steps 1 and 2, and navigates to Step 3 when activated without open input. Switching between steps MUST NOT discard unsaved draft changes. When the immediate predecessor has eligible unfinished items or unanswered prior plans, the overview MUST open on `Carry from last week`; otherwise it MUST open on `Write & plan` with landing focus preserved on the first `This week` entry input. Read-only and submitted reports MUST NOT render the editable step flow.

#### Scenario: Lead opens a week with unfinished predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and the immediate predecessor contains unfinished items not yet in the current draft
- **THEN** the `Report steps` list renders `Carry from last week` as `aria-current="step"`
- **AND** switching to `Write & plan` or `Preview & submit` preserves the live draft state

#### Scenario: Lead opens a week with no pending predecessor items

- **WHEN** an editable lead opens `/reporter/report/:reportId` and no predecessor items await carry-over or verdict
- **THEN** `Write & plan` is active by default
- **AND** landing focus stays on the first `This week` entry input

### Requirement: Step 1 MUST support selective batch carry-over without duplicates

In `Carry from last week`, the lead MUST be able to select one or more eligible unfinished items from the predecessor or open-work register, choose `Select all` or `Clear`, and carry the selection into `This week` or `Next week` behind one explicit inline confirmation that clearly explains before saving that carried published items can later be edited, moved, or closed, but not deleted or undone. Batch carry MUST write through the canonical draft save pipeline, preserve each carried item's `stableId`, skip any item whose `stableId` already exists in the selected draft, leave the predecessor report unmodified, and respect the published-record retention guard (`PUBLISHED_RECORD_LOCKED`). After carrying, Step 1 MUST display both remaining open items and a separate calm list of carried items showing each item's destination week (`In This week` or `In Next week`).

#### Scenario: Lead carries multiple unfinished items at once

- **WHEN** the lead selects two unfinished items from last week and confirms `Carry to This week`
- **THEN** both items are added to `This week` with their original `stableId` values in a single draft save
- **AND** the predecessor items remain read-only and cannot be duplicated on repeat carry
- **AND** carried published items respect the published-record retention guard and remain editable, movable, or resolvable on Step 2

### Requirement: Step 2 MUST split multi-line paste and support persistent Undo

In `Write & plan`, `StatusOverview` MUST display `This week` and `Next week` as stacked vertical numbered week sections inside each reporting unit without the read-only `Last week` section or empty half-row cells, and expose direct `+ Risk` and `+ Decision` actions in the unit header that open a compact composer and display saved unit records immediately beneath the header. Pasting multi-line text containing line breaks into a quick-entry textarea MUST split non-empty trimmed lines into individual items for that reporting unit and week in one draft save, report how many items were added, keep focus ready for further keyboard entry, and offer one Undo action. Inline text edits (`editItemText`) MUST also register an Undo action, and `ReadyOverviewHeader` MUST display a persistent `Undo` button while a reversible action is active so undo remains reachable after the toast closes.

#### Scenario: Lead pastes three lines into a unit entry field

- **WHEN** the lead pastes three non-empty lines separated by newlines into `+ What happened this week`
- **THEN** three separate `This week` items are saved in one draft write
- **AND** the persistent toolbar `Undo` button reverses the pasted batch

#### Scenario: Lead edits item text in place and undoes from the toolbar

- **WHEN** the lead edits an editable item's text inline and presses Enter
- **THEN** the toolbar `Undo` button becomes available and restores the previous item text when activated

### Requirement: Step 3 MUST show a read-only Head preview before submission

In `Preview & submit`, `LeadStatusOverviewContent` MUST render a read-only preview of the lead's live draft grouped by reporting unit (`Last week`, `This week`, `Next week`, unit health, Risks, and Decisions) alongside `LeadSubmitReadinessSummary`, ordering and numbering each week section's items by ascending `priorityRank` then durable `stableId` identically to the Head view. Returning to `Write & plan` via `Back to edit draft` MUST preserve all draft edits. Triggering submission from Step 3 MUST invoke the canonical `SubmitConfirmDialog` flow and MUST NOT simulate or bypass server submission.

#### Scenario: Lead reviews the report preview and returns to edit

- **WHEN** the lead opens `Preview & submit`
- **THEN** the read-only preview displays the current live draft items, risks, and decisions grouped by unit
- **AND** clicking `Back to edit draft` returns to `Write & plan` without losing any edits
