# Change: lead-weekly-v4-flow

## Why

The owner approved prototype v4 (a standalone mockup kept outside this repository; feedback «супер»): a lead's week becomes three steps — distribute last week's work once per record (`This week` / `Next week` / `Pause`, summary before apply, one explicit apply), write records under each product with the weeks stacked on a narrow screen, then check and submit with a way back to unconfirmed carried records. This change aligns the product to that narrowed scope **without** weakening carry-over identity, published-record retention, submitted-section protection, authorization, autosave guarantees or the canonical draft save path.

## What Changes

- `lead-weekly-guided-flow` and `guided-batch-carry-over` (only the week tabs and short labels remain open): Step 1 becomes per-record destination choice with a pre-apply summary and one explicit apply carrying a persistent plain-text warning (no second confirmation, no second status column). A `stableId` already present in the lead's open section in any week, including resolved records, is never offered or created again; stored records appear once in the carried summary with destination pills read from stored state (done Current rows stay read-only). Awaiting rows offer a one-press `This week` / `Next week` / `Pause` `aria-pressed` control; per-row marks plus `Select all` and one decision button in a fixed action row give all marked destination rows, including paused ones, one shared decision without offering Undo for Apply; items awaiting a prior-plan verdict keep their canonical controls (`Done`, `Won't do`, …) — no decision field is added. Placing a paused item keeps its paused status and reason, pausing clears `carriedOver`, pause reasons use the shared field validation, and a partial apply names failed rows with reasons while keeping their choices. Step navigation never writes and keeps pending choices; the address keeps the open step so a reload or Back returns to it, and an entry without a step opens where work waits. Step 2 adds the narrow-screen layout for editable sections using one stable `Tabs` tree: `This week` and `Next week` are stacked without week tabs (submitted and other non-editable sections keep the tabs), typed text/open editors/collapsed blocks survive width or editability changes, short localized week labels, year-less period dates, content-height week tabs and working in-place record navigation in the stack. Step 3 adds `Clarify` on unconfirmed carried records (routes to Step 2 with that record's editor open and focused), shows risks and decisions as text, keeps the Head order, and owns the preview address: `/preview` leads to this step for an editable report and to the overview for a submitted section, with no second preview screen. ADDED requirement locks canonical product guarantees (translations, roles, Head projection, submit validation, autosave/recovery).
- `carry-over-automation` (ADDED ×1): the guided Step 1 apply reuses automatic carry-over guarantees (stableId dedupe, submitted-section and lifecycle guards, no re-carry of published history, idempotent, race-safe; explicit `Pause` uses the canonical paused tuple with its reason).

## Out of scope

Drag-and-drop, moving a record to another reporting unit, the row `···` Details control, the Continue command and the `On pause` register are deferred; the week-move button and Alt+arrows already give the same move action.

## What Does Not Change

- Automatic carry-over rules, precedence, unconfirmed-carried semantics (`UNCONFIRMED_CARRIED_ITEM`) and race-safe writes.
- Published-record retention (`PUBLISHED_RECORD_LOCKED`): carried published records stay editable/movable/closable, never deletable; **Undo MUST NOT remove a published record**.
- Canonical draft save/autosave (DraftPatch, optimistic section version, offline announcement), the canonical item editor dialog, submit validation and `SubmitConfirmDialog`, roles and read-only/submitted rendering, Head projection ordering, typed `ru`/`en` dictionaries.
- Server routes, autosave mechanics, version-conflict resolution, undo, the report header and its status line, the submit confirmation dialog, slides and admin screens.
- Demo-only prototype behavior: localStorage, «Начать заново»/«Пустая неделя» test fixtures, synthetic data, «Отправить · демо». The prototype HTML is not ported; canonical components are reused.
- Approval of the mockup is not acceptance of the implementation; no stand or publication is implied.

## Impact

- Specs: the capability deltas under this change (`carry-over-automation`, `lead-overview-week-moves`, `lead-status-overview-actions`, `lead-weekly-guided-flow`, `tracked-work-continuation`).
- Web: `apps/web/src/features/report-pages/ui/lead/shell/` (guided flow, overview cards); shared `@weeklyreport/ui` pieces; new or updated dictionary keys; the `/preview` route redirect.
- API: no new write path; the Step 1 apply reuses the canonical draft save.
- Tests: behavioral UI regressions for destination reading, apply idempotency, skip-is-not-a-change, pause reason, verdict rows, narrow stacked weeks, Clarify focus and the preview route.

## Sources (Источники)

Handoff labels: `C1`–`C3` are items 1–3 of the handoff's acceptance criterion; `D1`–`D3` are its three pre-implementation divergence bullets (current-spec contradictions, carry-over and move contract, canonical guarantees). The handoff and the mockup are kept outside this repository.

| Requirement                                                                                               | Source                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three steps, adaptive entry, nav never writes silently                                                    | C1, D1; `openspec/specs/lead-weekly-guided-flow/spec.md:9`                                                                                                                                                           |
| Step 1: per-record destination, one explicit apply + visible warning, published protection                | C1, D1; `openspec/specs/lead-weekly-guided-flow/spec.md:25`; `openspec/specs/carry-over-automation/spec.md:16`; `packages/shared/src/schemas/report-sections/record-omission-disclosure/section-validation.types.ts` |
| Step 2: narrow stacked weeks without tabs while editable, short labels, year-less dates, stack navigation | C2, D1; `openspec/specs/lead-weekly-guided-flow/spec.md:36`                                                                                                                                                          |
| Step 3: unconfirmed rows route to the record, text risks/decisions, one readiness state, preview route    | C3, D3; `openspec/specs/lead-weekly-guided-flow/spec.md:51`; `openspec/specs/lead-overview-responsive-shell/spec.md`                                                                                                 |
| Canonical guarantees (translations, roles, projection, validation, autosave/recovery)                     | D3; `openspec/config.yaml` conventions                                                                                                                                                                               |
| Explicit pause, skip is not status change, stableId/dedupe, submitted-section protection                  | D2; `openspec/specs/carry-over-automation/spec.md`; `openspec/specs/item-progress-lifecycle/spec.md`; `openspec/specs/record-status-derivation/spec.md`                                                              |

## Remaining work

The week page stacks weeks even when editing is disabled. Check the read-only path separately from the editable layout. The delta covers the remaining work. The other requirements are in the current specifications.
