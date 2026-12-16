# Tasks

## 1. OpenSpec & Structure

- [x] Author OpenSpec proposal, design, delta specs, and tasks for `lead-weekly-guided-flow`
- [x] Register `guided-weekly-flow` folder in `project-structure.config.ts`

## 2. Web Model & Undo Foundation (`@weeklyreport/web`)

- [x] Implement `guided-weekly-model.ts` (carry candidate collection with `stableId` deduplication, batch carry builder, multi-line paste splitter)
- [x] Expose reactive latest-undo handle from `useOverviewUndo` and route inline text edits (`editItemText`) through `undo.write`
- [x] Add two-column mode (`hidePreviousColumn`, `hideStepsList`) and `onPasteLines` support to `StatusOverview`, `OverviewWeekGrid`, `LineageRow`, and `StatusOverviewTimelineFooter`

## 3. Guided 3-Step UI (`@weeklyreport/web`)

- [x] Implement `GuidedStepper`, `GuidedCarryStep`, `GuidedPreviewStep`, `GuidedWeeklyShell`, and `useGuidedWeeklyFlow`
- [x] Wire stepper, persistent toolbar `Undo`, Step 1 / Step 2 / Step 3 views, and multi-line paste into `LeadStatusOverviewContent`, `ReadyOverviewHeader`, and `useOverviewController`
- [x] Add two-column CSS rule to `apps/web/src/styles/app.css`

## 4. Cleanup, Tests & Verification

- [x] Remove `docs/design/weekly-report/` and update `docs/README.md`
- [x] Add unit and integration tests for all three steps, batch carry, multi-line paste, persistent undo, and read-only preview; update affected overview tests
- [x] Run `pnpm format:check`, `pnpm lint`, `pnpm layers`, `pnpm copies`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm spec:check`
