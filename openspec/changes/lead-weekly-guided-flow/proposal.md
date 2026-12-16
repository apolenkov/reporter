# Proposal

## Why

Leads authoring a weekly report currently face three dense columns, separate collapsed disclosures, and single-item carry-over actions on one screen. Moving unfinished work from last week takes many individual clicks or a destructive full-draft overwrite, pasting multiple lines merges them into one item, inline text edits lack undo, and pre-submit confirmation shows only record counts instead of what leadership will read.

## What Changes

- Organize editable `LeadStatusOverview` into three interactive steps on the existing `/reporter/report/:reportId` screen: **1. Carry from last week**, **2. Write & plan**, and **3. Preview & submit**.
- Add multi-select batch carry-over on Step 1 for unfinished predecessor items and earlier open work with one explicit confirmation, `stableId` duplicate prevention, read-only history preservation, and single-action Undo.
- Focus Step 2 on stacked vertical numbered `This week` and `Next week` sections per unit (eliminating empty half-row cells) with direct `+ Risk` / `+ Decision` inline capture beneath the unit header, continuous Enter entry, multi-line paste splitting into individual items, and Undo for inline text edits.
- Surface a persistent `Undo` control in the overview toolbar alongside autosave status and `Submit`.
- Render a read-only Head report preview and readiness summary in Step 3 with lossless return to draft editing and canonical submission confirmation.
- Remove the standalone static HTML mockup directory `docs/design/weekly-report` and its reference in `docs/README.md`.

## Capabilities

### New Capabilities

- `lead-weekly-guided-flow`: three-step guided authoring flow, batch carry-over without duplicates, multi-line paste splitting, persistent overview undo, and inline read-only Head preview before submission.

### Modified Capabilities

- `lead-status-overview`: make the four-step report list an interactive three-step guided flow on editable overviews and hide the read-only `Last week` column while working in Step 2.

## Non-goals

- No new backend database tables, Prisma migrations, or custom tRPC authorization chains; all writes reuse the canonical draft save, plan resolution, and submit endpoints.
- No fake or simulated submission flow; submission stays gated by canonical readiness validation and `SubmitConfirmDialog`.
- No changes to read-only submitted reports, Head dashboard, or Slides deck contracts.

## Impact

- `apps/web/src/features/report-pages/ui/lead/` (new `guided-weekly-flow` module, header/toolbar undo & step wiring, controller integration)
- `apps/web/src/features/report-sections/ui/` (`StatusOverview` two-column mode and multi-line paste callback on quick-entry inputs)
- `apps/web/src/styles/app.css` (two-column overview grid styling)
- `docs/design/weekly-report/` removed; `docs/README.md` updated
