# Change: lead-weekly-v4-flow

## Why

The owner approved prototype v4 (`.agy/prototype-v4.html`, feedback «супер», TASK-1423 handoff): a lead's week becomes three steps — distribute last week's work once per record (`This week` / `Next week` / `Pause`, summary before apply, one explicit apply), write records under each product with both weeks side by side (stacked on a phone), then check and submit. The current contracts contradict this in the exact places the handoff lists: `lead-weekly-guided-flow` mandates a separate confirmation for carry and vertical-only week sections with header-level risk/decision actions; `lead-overview-week-moves` forbids dragging cards; `tracked-work-continuation` removed continuation entry points from the Overview that v4 brings back («arrow with plus»). This change aligns the product to v4 **without** weakening carry-over identity, published-record retention, submitted-section protection, authorization, or autosave guarantees.

## What Changes

- `lead-weekly-guided-flow` (MODIFIED ×4, ADDED ×1): step 1 becomes per-record destination choice with a pre-apply summary and one explicit apply carrying a persistent visible warning (no second confirmation, no second status column); step 2 becomes adaptive week columns per product (side-by-side wide, stacked narrow), per-unit/per-week inputs, `···` details entry, explicit pause register; step 3 routes unconfirmed carried rows to the record and shares one readiness state with the blockers list; ADDED requirement locks canonical product guarantees (translations, roles, Head projection, submit validation, autosave/recovery).
- `lead-overview-week-moves` (MODIFIED ×3, ADDED ×1): pointer drag becomes a first-class move affordance (keyboard and tap paths unchanged, no drag on touch); the card action row is not redefined here — it is referenced from `lead-status-overview-actions` as its single definition; moves stay bounded to Current/Next and keep the stable-identity collision rejection; a drop onto a different reporting unit is written conditionally on the tasks §1 write-path/permission verification (HANDOFF:18); ADDED requirement: pause/resume is always explicit with the canonical pause tuple and never inferred from skipping.
- `tracked-work-continuation` (ADDED ×1): re-introduces the Overview entry point for the existing Continue command (arrow with plus) with unchanged command semantics. **This supersedes the earlier surface-removal boundary recorded in that specification's Purpose** — flagged for coordinator review.
- `carry-over-automation` (ADDED ×1): the guided step-1 apply reuses automatic carry-over guarantees (stableId dedupe, submitted-section and lifecycle guards, no re-carry of published history, idempotent, race-safe).
- `lead-status-overview-actions` (MODIFIED ×1): the card action row gains a single-level `···` Details control opening the canonical editor dialog, so commands collapsed on narrow layouts stay reachable; nested menus remain forbidden.

## What Does Not Change

- Automatic carry-over rules, precedence, unconfirmed-carried semantics (`UNCONFIRMED_CARRIED_ITEM`) and race-safe writes.
- Published-record retention (`PUBLISHED_RECORD_LOCKED`): carried published records stay editable/movable/closable, never deletable; **no Undo is promised for the carry apply**.
- Canonical draft save/autosave (DraftPatch, optimistic section version, offline announcement), canonical editor dialog, submit validation and `SubmitConfirmDialog`, roles and read-only/submitted rendering, Head projection ordering, typed `ru`/`en` dictionaries.
- Demo-only prototype behavior: localStorage, «Начать заново»/«Пустая неделя» test fixtures, synthetic data, «Отправить · демо». The prototype HTML is not ported; canonical components are reused.
- Approval of the mockup is not acceptance of the implementation; no stand or publication is implied.

## Impact

- Specs: the five capability deltas under this change; archive will rewrite four guided-flow, three week-moves and one overview-actions requirements, plus the canonical `lead-weekly-guided-flow` Purpose (tasks §0).
- Web: `apps/web/src/features/report-pages/ui/lead/shell/` (guided flow, overview cards); `@weeklyreport/ui` shared pieces; new dictionary keys.
- API: expected to reuse existing write paths; any newly needed server guard is proven by tests first (see tasks).
- Tests: behavioral UI regressions and agent-browser acceptance matrix (both starts, split carry, races/repeats, reload, 320/375/1360, foreign data).

## Sources (Источники)

| Requirement                                                                                                             | Source                                                                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Three steps, adaptive entry, nav never writes silently                                                                  | HANDOFF-1423.md:11, :17; `openspec/specs/lead-weekly-guided-flow/spec.md:9`                                                                                                                  |
| Step 1: per-record destination, one explicit apply + visible warning, published protection without Undo promise         | HANDOFF-1423.md:11, :15, :17; `openspec/specs/lead-weekly-guided-flow/spec.md:25`; `packages/shared/src/schemas/report-sections/record-omission-disclosure/section-validation.types.ts`      |
| Step 2: adaptive columns, per-unit inputs, paste/Enter/inline edit, `···` details, pause register                       | HANDOFF-1423.md:12, :13, :17; `openspec/specs/lead-weekly-guided-flow/spec.md:36`; `openspec/specs/lead-status-overview-actions/spec.md:206`                                                 |
| Step 3: unconfirmed rows route to records, one readiness state, canonical submit                                        | HANDOFF-1423.md:13, :19; `openspec/specs/lead-weekly-guided-flow/spec.md:51`; `openspec/specs/lead-overview-responsive-shell/spec.md`                                                        |
| Canonical guarantees (translations, roles, projection, risks/decisions at product level, validation, autosave/recovery) | HANDOFF-1423.md:19; `openspec/config.yaml` conventions                                                                                                                                       |
| Drag moves, moves bounded to next week, touch/keyboard preserved                                                        | HANDOFF-1423.md:13, :18; `openspec/specs/lead-overview-week-moves/spec.md:11, :113`                                                                                                          |
| Explicit pause, skip is not status change, stableId/dedupe, submitted-section protection, no re-carry, no text cloning  | HANDOFF-1423.md:18; `openspec/specs/carry-over-automation/spec.md`; `openspec/specs/record-status-derivation/spec.md`                                                                        |
| Arrow-with-plus Continue on Overview                                                                                    | HANDOFF-1423.md:13; `openspec/specs/tracked-work-continuation/spec.md` (Purpose boundary superseded); `openspec/specs/record-status-derivation/spec.md` («distinct from Continue next week») |
| `···` Details control, accessibility of hidden actions                                                                  | HANDOFF-1423.md:13, :17; `openspec/specs/lead-status-overview-actions/spec.md:206`                                                                                                           |
