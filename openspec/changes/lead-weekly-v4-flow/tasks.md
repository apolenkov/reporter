## 0. Pre-flight (no product code)

- [ ] Update the working tree before starting (the handoff compared sources at `6e144822`; re-check the current baseline).
- [ ] Pass `pnpm spec:check` (`openspec validate --all --strict`) on this change under `openspec/changes/lead-weekly-v4-flow/` before any implementation.
- [ ] Confirm the coordinator has accepted the `tracked-work-continuation` Purpose-boundary supersession (Overview Continue control, including its second entry inside `···` Details) and the `···` Details control replacing the no-overflow rule; otherwise the affected deltas stay blocked. The two Purpose rewrites below are part of that acceptance.
- [ ] When this delta is applied/archived, update the canonical Purpose of `openspec/specs/lead-weekly-guided-flow/spec.md` (line 5): it still promises «stacked numbered week sections … direct inline risk/decision capture», while the v4 MODIFIED requirements replace those with adaptive week columns and unit-level Risk/Decision only through the `···` Details entry. Purpose changes are not applied by OpenSpec delta archival (repo precedent: `openspec/changes/lead-incomplete-record-drafts/tasks.md:78`), so the gate applying this delta MUST rewrite that Purpose; otherwise the archived specification contradicts its own requirements.
- [ ] When this delta is applied/archived, also rewrite the canonical Purpose of `openspec/specs/tracked-work-continuation/spec.md` (line 5): it records that the linked-continuation Overview surface was removed and that the retained paths «MUST NOT gain additional Status Overview entry points», which the ADDED Overview Continue requirement supersedes. Archival does not apply Purpose changes (same precedent), so the gate applying this delta MUST rewrite it; otherwise the archived specification contradicts its own requirement.
- [ ] Treat the prototype and any proof script written for it as material outside this repository: they are mockup context only, nothing in this change depends on them, and acceptance for this change is §5 plus the Verification list below.

## 1. Contract verification against code (no invented API)

- [ ] Record the exact canonical draft save path and `DraftPatch` shape used by the overview (draft module under `apps/web/src/features/report-pages/ui/lead/...` and the `lead-form-draft-*` specs); all v4 writes must map onto it.
- [ ] Identify the existing tRPC write used by the current week-move icon (placement-or-acknowledgement per `record-status-derivation`) and verify it supports drop-driven moves unchanged.
- [ ] Verify against API and roles whether that canonical write path accepts a cross-unit (product/direction) reassignment from a drag drop, with placement allowed only into units assigned to the lead (roles per `openspec/config.yaml`); record the verdict against the conditional in `lead-overview-week-moves` (handoff D2). The same verdict gates the unit control inside the `···` Details editor: if unconfirmed, drop zones stay bounded to the record's own unit, Details shows the unit read-only, and no Overview-specific cross-unit mutation is invented. The verification also proves the stage-validity branch: whether the canonical write rejects a cross-unit reassignment whose Product item carries a stage the target unit does not own, and whether the canonical editor saves a unit change together with a stage set valid for the new unit in one write.
- [ ] Identify the existing continuation (Continue) command and its completed-record validation (`tracked-work-continuation`); verify the Overview control can call it without a new mutation path.
- [ ] Verify the canonical paused tuple in `packages/shared/src/schemas/` and how the current UI prompts for a reason; the required non-blank reason itself is already a base invariant (`openspec/specs/item-progress-lifecycle/spec.md:70`, `:77-81`), so only the code path and the Step 1 prompt are checked here.
- [ ] Prove the destination read-model of Step 1 from stored section data, with no new field, by the fixed priority the delta requires (one `stableId` may hold several occurrences per `item-progress-lifecycle`): an occurrence stored with the paused tuple reads as `Pause`, an explicit next-week plan — an active Next occurrence or a Current occurrence carrying a saved `nextStepText` — reads as `Next week`, otherwise an active Current occurrence reads as `This week` (including a carried, unconfirmed one); the automatic Paused-work projection (`carry-over-automation`) is distinguishable from a stored pause. If any destination cannot be read this way, STOP and open a follow-up OpenSpec delta — do not invent a decision flag.
- [ ] Verify each v4 destination maps to an existing write: `This week` → for an item awaiting a decision, placement as a carried occurrence keeping `carriedOver` (cleared later by confirmation, edit, or outcome); `Next week` → the placement branch of `record-status-derivation` into Next clearing `carriedOver`, proven to be that branch because editable destination rows never carry a stored `nextStepText` (records with a stored plan or a stored pause are decided pills and are never routed to a write from the apply); `Pause` → canonical paused tuple. Separately verify the canonical `lead-plan-verdict` path serves the Step 1 verdict rows through the existing linked-occurrence update or prior-plan outcome command. If any destination has no canonical write path, STOP and open a follow-up OpenSpec delta — do not invent an endpoint.
- [ ] Verify validation code surfaces from base specs and code, and let the requirements follow the proof, not the reverse: `UNCONFIRMED_CARRIED_ITEM` (base `carry-over-automation`) and `PUBLISHED_RECORD_LOCKED` (base `lead-weekly-guided-flow`) are named in the deltas; `SECTION_ALREADY_SUBMITTED` is named in base `report-section-write-gates` and in `packages/shared/src/schemas/report-sections/record-omission-disclosure/section-validation.types.ts` — confirm it is the code the Step 1 apply receives on a submitted section; the resolved/cancelled-item lock appears in `section-validation.types.ts` as `ITEM_RESOLUTION_LOCKED` but is named in no `openspec/specs/` base spec, so this change keeps it out of requirement text until its surface and message are proven here. Verify how Step 3 and the blockers list consume these codes.
- [ ] Verify the assigned-units query behind `Choose product or direction` returns only units assigned to the lead (roles per `openspec/config.yaml`).
- [ ] Verify whether the canonical item editor already exposes unit change, status, stage, priority, history, the week-move commands, and the Continue command; the unit change is tied to the cross-unit verdict above (read-only until confirmed). If priority, history, or Continue is missing from the dialog, file it as an explicit gap task with a failing test before extending; until Continue is proven reachable from Details, the narrow layout keeps the Continue icon in the row.
- [ ] Verify week-header dates come from report period data (never hardcoded), and unit-level Risk/Decision creation reuses the canonical Risks & Decisions dialogs (`record-status-derivation`: alarms never stored on items); the unit-header `···` Details entry — the only Risk/Decision entry when a unit holds no records — must reach those dialogs at one level, opening no nested menu.

## 2. Shared & UI

- [ ] Add typed `ru`/`en` dictionary keys for every new string (step names, destinations, warning, tally, pause register, Details, narrow-layout labels); Russian first; no string literals in components.
- [ ] Build the destination segmented control (`This week` / `Next week` / `Pause`, `aria-pressed`) and the pre-apply tally in `@weeklyreport/ui`.
- [ ] Build the adaptive week-column layout (side-by-side wide, stacked narrow) with dated distinct headers and week drop zones (each week column together with its dated header, per `lead-overview-week-moves`); drag stays pointer-only and the keyboard and touch paths are the icon, `Alt+Arrow`, and the Details control.
- [ ] Build the `On pause` fold listing and the collapse/expand product toggle (`aria-expanded`).
- [ ] Wire the `···` Details control to the canonical editor dialog (single level) and confirm focus return and Tab-order rules.

## 3. API (only where §1 proved a real gap)

- [ ] Add a failing draft-save test proving placement dedup by `stableId` only (identical text with distinct lineage both persist).
- [ ] Add a failing test proving no placement beyond Next week and rejection of a move/drop colliding with a linked continuation already in the target week.
- [ ] Add a failing test proving a Step 1 apply against a `submitted` section rejects with the canonical code and zero partial writes.
- [ ] Implement the minimum server-side validation the three tests demand; extend existing validators, do not add parallel endpoints.

## 4. Web

- [ ] Rebuild Step 1 to the v4 apply model: per-record destinations with one decided pill per `stableId` under the §1 read priority, `lead-plan-verdict` verdict rows that write immediately through the canonical verdict path, tally, persistent visible warning, one explicit apply through the canonical save; remove the separate confirmation; step navigation never writes (pending selection stays and focus lands on the apply control).
- [ ] Rebuild Step 2: per-product adaptive columns, per-week inputs (Enter, multi-line paste with count report, near-duplicate note without merging), inline text edit, the flat action row as defined in `lead-status-overview-actions` (including `···` Details); replace the unit-header `+ Risk` / `+ Decision` composers with a header `···` Details entry opening the canonical dialogs, so empty units keep an entry.
- [ ] Rebuild Step 3: grouped read-only preview matching the Head order (`priorityRank` then `stableId`), `Clarify` route to unconfirmed carried rows, one readiness state with `Before you submit`, canonical `SubmitConfirmDialog`, `Back to edit draft` preserving edits.
- [ ] Implement pointer drag with collision, same-cell no-op, placement-or-acknowledgement, and cross-unit stage-validity rules; verify touch never starts a drag and collapsed narrow-layout commands remain reachable.
- [ ] Keep autosave, offline announcement, stale-version revert, and editor discard rules untouched; verify they still fire from every new control.

## 5. Tests & acceptance

- [ ] Component and edge-case regression tests (Vitest + Testing Library) for: both starts (pending carry / empty week), nav-never-writes, idempotent apply, pause requires reason, Clarify routing, reload after the apply (Step 1 stays closed, pills read from stored state, a repeated `This week` choice writes nothing), narrow-layout keyboard reachability (move and Continue inside Details), one decided row per `stableId` under the destination priority (a Current+Next pair and a saved `nextStepText` each read as one decided `Next week` pill), a prior-plan verdict from Step 1 (`Done` and `Won't do` through the canonical verdict path, the pending count drops without the apply), a drop applied exactly once whose notification then closes (the persistent header Undo restores the original reporting unit and week in one reverse write, and a second activation writes nothing), and a pasted batch undone through the persistent button after its toast closed.
- [ ] agent-browser acceptance matrix, one session per case: both starts, split carry (same batch to This/Next/Pause), races and repeat apply in two tabs, edit after reload, 320/375/1360 widths, keyboard-only pass, touch pass, foreign/submitted data unwritable in all three steps, a cross-unit drop with incompatible stages refused with the Details-editor route explained. Database-backed phases use the guarded reset and explicit seed from `AGENTS.md`.
- [ ] Language acceptance is a separate owner pass; visual defects, failures, or unknown results are not PASS.

## Verification

- [ ] `pnpm format:check`
- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] `pnpm build`
- [ ] `pnpm spec:check`
- [ ] `git diff --check`
