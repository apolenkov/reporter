## Why

When Lead A has nothing eligible to carry over from the previous week and submits their new section early, carry-over rejects the whole run on Lead A's submitted section and writes no `CarryOverExecution`. Every later automatic trigger retries and fails the same way, so Lead B's unfinished work and unresolved decisions never arrive.

Existing `openspec/specs/carry-over-automation/spec.md` restricts section locking and submitted checks to authors present in the carry-over plan, while `CarryOverService.executeCarryOver`, `planCarriedEntries`, and `assertNoSubmittedTarget` currently treat every matched author in `source ∩ target` as planned even when their carry-over entry is empty.

## What Changes

- Define carry-over participants inside `source ∩ target` using pre-lineage-dedupe eligibility (at least one carryable item or unresolved decision with an attached target parent), unioned on replay with authors referenced by `existingExecution.records` (failing closed to all matched authors if any record cannot be attributed).
- Keep `assertUniqueCarriedAuthors` across all matched `source ∩ target` sections before participant filtering.
- Anchor zero-participant runs on matched `draft` target sections (recording a 0/0 `CarryOverExecution` without incrementing `ReportSection.version`) and fail closed with `CarryOverDomainError` when all matched target sections are `submitted`, never passing an empty target list to `writeCarryOver`.
- Preserve `writeCarryOver` locking, editability re-check, submitted-before-replay ordering, race conflict classification, unresolved decision cloning, and insert-driven `ReportSection.version` increments unchanged.

## Non-goals

- No UI changes, manual carry-over controls, or user-facing copy changes.
- No Prisma schema changes or database migrations.
- No relaxation of `writeCarryOver` locks, submitted-section checks, replay ordering, or `ReportSection.version` rules.
- No changes to item/decision eligibility precedence or `auto-carry-over` retry/classification policy.

## Impact

- Spec: `openspec/specs/carry-over-automation/spec.md` gains explicit participant-selection, zero-participant anchor, and safety-boundary requirements.
- Tests: boundary contract test in `apps/api/src/modules/carry-over/carry-over-2/carry-over.participants.test.ts` (one failing D2 example plus green negative/preservation checks).
- Follow-up implementation: `apps/api/src/modules/carry-over/carry-over-plan.ts`, `carry-over-2/carry-over.service.ts`, and `carry-over/carry-over.prisma-repository.ts` (exposing already-loaded `records` from `readExecutionByDedupeKey`).
