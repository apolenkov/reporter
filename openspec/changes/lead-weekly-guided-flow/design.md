# Design

## Context

`LeadStatusOverview` already loads the current section, immediate predecessor section (`leadForm.statusOverview`), and earlier open work (`leadForm.openWork`), and coordinates writes through `useLeadFormDraftCore` and `useOverviewUndo`. This change reorganizes that existing surface into three focused steps without adding new server endpoints or duplicating persistence logic.

## Before / After Flow

- **Before:** One three-column screen (`Last week | This week | Next week`) with non-interactive 4-step text, per-item prior-plan verdicts, collapsed `OpenWorkRegister`, destructive `FillFrom`, single-item paste, no undo on inline text edit, toast-only 8-second undo, and count-only `SubmitConfirmDialog`.
- **After:**
  1. **Step 1 (`carry`)** — Opens automatically when the immediate predecessor has unfinished items or unanswered prior plans; also reachable anytime from the stepper. Lists eligible items from `Last week` and `OpenWorkRegister` deduplicated by `stableId`. Leads can check multiple items and confirm one batch carry into `This week` or `Next week` via `undo.commit` (`week-items` draft patch, respecting `PUBLISHED_RECORD_LOCKED` on published lineage), or record individual verdicts/replans.
  2. **Step 2 (`write`)** — Opens automatically when no predecessor carry items remain, or after Step 1. Renders each unit in `StatusOverview` as stacked vertical numbered week sections (`This week` followed by `Next week`, without `Last week` clutter or empty half-row cells), with direct `+ Risk` and `+ Decision` header buttons that open a compact all-fields-visible composer and show saved risks/decisions immediately beneath the unit header. Pasting multi-line text splits non-empty lines into individual items in one `undo.write` batch. Inline text edits route through `undo.write`.
  3. **Step 3 (`preview`)** — Renders a read-only Head preview of all reporting units (`This week`, `Next week`, unit health, Risks, Decisions) directly from the live draft alongside `LeadSubmitReadinessSummary`, `Back to edit draft`, and the canonical submit confirmation trigger.
- **Toolbar Undo:** `useOverviewUndo` exposes the latest valid undo offer as reactive state rendered in `ReadyOverviewHeader` beside autosave status and `Submit`.

## Load-Bearing Invariants Preserved

- **Previous stays read-only:** Batch carry and verdicts write exclusively to the selected period's draft; predecessor snapshots and rows are never mutated.
- **At most one active occurrence per `stableId` per week:** Candidate selection and batch carry filter against existing `current` and `next` `stableId` sets before applying a patch.
- **Canonical persistence & lifecycle:** All writes go through `saveDraft` / `resolvePlan` / `submit` with existing version CAS and `leadProcedure` chains; `periodState` and lifecycle tuples are untouched.
- **English UI copy & accessibility:** All UI strings in `apps/web/src/**/*.tsx` remain English; stepper controls expose `aria-current="step"`, keyboard navigation, and 44px mobile touch targets.

## Rollout Notes

- Frontend-only change inside `@weeklyreport/web`; zero DB migrations or API breaking changes.
- Standalone `docs/design/weekly-report` mockup is removed in the same branch to preserve one source of truth.
