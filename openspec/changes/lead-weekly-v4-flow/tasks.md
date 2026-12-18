## 0. Pre-flight (no product code)

- [ ] Update the working tree before starting (the handoff compared sources at `6e144822`; re-check the current baseline).
- [ ] Move this change from `.agy/draft/openspec/changes/lead-weekly-v4-flow/` to `openspec/changes/lead-weekly-v4-flow/` and pass `pnpm spec:check` (`openspec validate --all --strict`) before any implementation.
- [ ] Confirm the coordinator has accepted the `tracked-work-continuation` Purpose-boundary supersession (Overview Continue control) and the `···` Details control replacing the no-overflow rule; otherwise the affected deltas stay blocked.
- [ ] When this delta is applied/archived, update the canonical Purpose of `openspec/specs/lead-weekly-guided-flow/spec.md` (line 5): it still promises «stacked numbered week sections … direct inline risk/decision capture», while the v4 MODIFIED requirements replace those with adaptive week columns and unit-level Risk/Decision only through the `···` Details entry. Purpose changes are not applied by OpenSpec delta archival (repo precedent: `openspec/changes/lead-incomplete-record-drafts/tasks.md:78`), so the gate applying this delta MUST rewrite that Purpose; otherwise the archived specification contradicts its own requirements.
- [ ] Re-run the prototype proof only as mockup context (`verify-v4.cjs` in the plan folder); it is not Reporter CI.

## 1. Contract verification against code (no invented API)

- [ ] Record the exact canonical draft save path and `DraftPatch` shape used by the overview (draft module under `apps/web/src/features/report-pages/ui/lead/...` and the `lead-form-draft-*` specs); all v4 writes must map onto it.
- [ ] Identify the existing tRPC write used by the current week-move icon (placement-or-acknowledgement per `record-status-derivation`) and verify it supports drop-driven moves unchanged.
- [ ] Verify against API and roles whether that canonical write path accepts a cross-unit (product/direction) reassignment from a drag drop, with placement allowed only into units assigned to the lead (roles per `openspec/config.yaml`); record the verdict against the conditional in `lead-overview-week-moves` (HANDOFF:18). If unconfirmed, drop targets stay bounded to the record's own unit and no Overview-specific cross-unit mutation is invented.
- [ ] Identify the existing continuation (Continue) command and its completed-record validation (`tracked-work-continuation`); verify the Overview control can call it without a new mutation path.
- [ ] Verify the canonical paused tuple and required pause reason in `packages/shared/src/schemas/` and how the current UI prompts for a reason.
- [ ] Verify each v4 destination maps to an existing write: `This week` → placement keeping `carriedOver` (cleared later by confirmation, edit, or outcome); `Next week` → move to Next clearing `carriedOver`; `Pause` → canonical paused tuple. If any destination has no canonical write path, STOP and open a follow-up OpenSpec delta — do not invent an endpoint.
- [ ] Verify validation code surfaces from base specs and code, and let the requirements follow the proof, not the reverse: `UNCONFIRMED_CARRIED_ITEM` (base `carry-over-automation`) and `PUBLISHED_RECORD_LOCKED` (base `lead-weekly-guided-flow`) are named in the deltas; `SECTION_ALREADY_SUBMITTED` is named in base `report-section-write-gates` and in `packages/shared/src/schemas/report-sections/record-omission-disclosure/section-validation.types.ts` — confirm it is the code the Step 1 apply receives on a submitted section; the resolved/cancelled-item lock appears in `section-validation.types.ts` as `ITEM_RESOLUTION_LOCKED` but is named in no `openspec/specs/` base spec, so this change keeps it out of requirement text until its surface and message are proven here. Verify how Step 3 and the blockers list consume these codes.
- [ ] Verify the assigned-units query behind `Choose product or direction` returns only units assigned to the lead (roles per `openspec/config.yaml`).
- [ ] Verify whether the canonical item editor already exposes unit change, status, stage, priority, history, and the week-move commands; if priority or history is missing from the dialog, file it as an explicit gap task with a failing test before extending.
- [ ] Verify week-header dates come from report period data (never hardcoded), and unit-level Risk/Decision creation reuses the canonical Risks & Decisions dialogs (`record-status-derivation`: alarms never stored on items).

## 2. Shared & UI

- [ ] Add typed `ru`/`en` dictionary keys for every new string (step names, destinations, warning, tally, pause register, Details, narrow-layout labels); Russian first; no string literals in components.
- [ ] Build the destination segmented control (`This week` / `Next week` / `Pause`, `aria-pressed`) and the pre-apply tally in `@weeklyreport/ui`.
- [ ] Build the adaptive week-column layout (side-by-side wide, stacked narrow) with dated distinct headers and drop-target headers as accessible drop zones.
- [ ] Build the `On pause` fold listing and the collapse/expand product toggle (`aria-expanded`).
- [ ] Wire the `···` Details control to the canonical editor dialog (single level) and confirm focus return and Tab-order rules.

## 3. API (only where §1 proved a real gap)

- [ ] Add a failing draft-save test proving placement dedup by `stableId` only (identical text with distinct lineage both persist).
- [ ] Add a failing test proving no placement beyond Next week and rejection of a move/drop colliding with a linked continuation already in the target week.
- [ ] Add a failing test proving a Step 1 apply against a `submitted` section rejects with the canonical code and zero partial writes.
- [ ] Implement the minimum server-side validation the three tests demand; extend existing validators, do not add parallel endpoints.

## 4. Web

- [ ] Rebuild Step 1 to the v4 apply model: per-record destinations, tally, persistent visible warning, one explicit apply through the canonical save; remove the separate confirmation; step navigation never writes (pending selection stays and focus lands on the apply control).
- [ ] Rebuild Step 2: per-product adaptive columns, per-week inputs (Enter, multi-line paste with count report, near-duplicate note without merging), inline text edit, action cluster (status circle, week-move, Continue, Pause) and `···` Details; remove unit-header `+ Risk` / `+ Decision` composers in favor of the Details entry to the canonical dialogs.
- [ ] Rebuild Step 3: grouped read-only preview matching the Head order (`priorityRank` then `stableId`), `Clarify` route to unconfirmed carried rows, one readiness state with `Before you submit`, canonical `SubmitConfirmDialog`, `Back to edit draft` preserving edits.
- [ ] Implement pointer drag with collision and same-cell no-op rules; verify touch never starts a drag and collapsed narrow-layout commands remain reachable.
- [ ] Keep autosave, offline announcement, stale-version revert, and editor discard rules untouched; verify they still fire from every new control.

## 5. Tests & acceptance

- [ ] Component and edge-case regression tests (Vitest + Testing Library) for: both starts (pending carry / empty week), nav-never-writes, idempotent apply, pause requires reason, Clarify routing, narrow-layout keyboard reachability.
- [ ] agent-browser acceptance matrix, one session per case: both starts, split carry (same batch to This/Next/Pause), races and repeat apply in two tabs, edit after reload, 320/375/1360 widths, keyboard-only pass, touch pass, foreign/submitted data unwritable in all three steps. Database-backed phases use the guarded reset and explicit seed from `AGENTS.md`.
- [ ] Language acceptance is a separate owner pass; visual defects, failures, or unknown results are not PASS.

## Verification

- [ ] `pnpm format:check`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm build`
- [ ] `pnpm spec:check`
- [ ] `git diff --check`
