# Design: Define Carry-Over Participants

## Before and After Data Flow

```text
BEFORE (D2 defect):
  sourceSections ∩ targetSections
    ├─► assertNoSubmittedTarget(ALL matched)   <-- empty submitted A blocks B
    ├─► planCarriedEntries(ALL matched)        <-- emits empty entry for A
    ├─► assertUniqueCarriedAuthors(ALL matched)
    └─► writeCarryOver(ALL matched targets)

AFTER (define-carry-participants):
  sourceSections ∩ targetSections
    ├─► assertUniqueCarriedAuthors(ALL matched)  [unchanged structural gate]
    ├─► selectParticipants(matched, existingExecutionRecords)
    │     = preDedupeEligibleAuthors
    │       ∪ priorExecutionRecordedAuthors      [fail-closed to ALL targets if unattributable]
    ├─► selectPlannedTargets(matched, participants)
    │     ├─ participants.size > 0  ─► targetSections for participants
    │     └─ participants.size == 0 ─► matched draft targetSections
    │                                  (if none are draft ─► CarryOverDomainError)
    ├─► assertNoSubmittedTarget(plannedTargets)  [blocks real work & replay]
    └─► writeCarryOver(plannedTargets)           [unchanged lock/gate/replay/version order]
```

## Safe Participant Criterion

Let $M$ be the matched author pairs in `sourceSections ∩ targetSections`:

1. **Duplicate-author gate first**: `assertUniqueCarriedAuthors` runs on all pairs in $M$ before any filtering. Duplicate source sections for an `authorId` still raise `CarryOverDomainError` even when both hold zero carryable rows.
2. **Pre-dedupe eligibility**: An author $a \in M$ is eligible if `sourceSection` contains at least one:
   - carryable item: `(isExplicitCommitment || isContinuation)`, `workflowStatus ∉ {done, paused, postponed}`, `resolution == null`, with its product or activity parent attached to `targetSection`; **or**
   - unresolved decision: `resolvedAt == null`, with its product or activity parent attached to `targetSection`.
     Evaluated **before** subtracting `targetItemLineage` and `targetDecisionLineage`.
3. **Replay record union**: When `existingExecution !== null`, also include every target author who owns any `sourceItemId` / `sourceDecisionId` in `sourceSections` or `targetItemId` / `targetDecisionId` in `targetSections` referenced by `existingExecution.records`. `CarryOverPrismaRepository.readExecutionByDedupeKey` already queries `include: { records: true }`, so exposing execution records on `CarryOverRepository` adds no schema change and no extra SQL query. If any record in `existingExecution.records` cannot be attributed to an author in `sourceSections` or `targetSections` (for example, both an unpublished source row and its target row were deleted), fail closed by including all target authors, even those whose source sections have disappeared.
4. **Zero-participant anchor**: When the resulting participant set is empty and $M \neq \emptyset$, anchor `plannedTargets` on matched `draft` target sections so `writeCarryOver` locks a non-empty set and writes a 0/0 `CarryOverExecution` without bumping `ReportSection.version`. If all matched target sections are `submitted`, throw `CarryOverDomainError` before calling `saveCarryOver`.

## Unsafe Criteria Rejected

| Candidate criterion                                                                                                   | Why it is unsafe                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Filter by `items.length + decisions.length > 0` **after** `targetItemLineage` / `targetDecisionLineage` deduplication | **Breaks submitted gate on replay**: once Run 1 carries `L_a` into Alpha and Alpha confirms and submits, replay sees `L_a` in `targetItemLineage`, computes 0 rows, drops Alpha from `assertNoSubmittedTarget` and `writeCarryOver`, and resolves the existing execution instead of rejecting. Also bypasses fresh-run protection when `L_a` is already in a submitted target, and passes `[]` to `writeCarryOver` on 0/0 runs (`ReportSectionNotFoundError`). |
| Pre-dedupe eligibility **without** `existingExecution.records` on replay                                              | **Breaks submitted gate on mutated replay**: after Run 1 carried `L_a` into Alpha and Alpha submitted, detaching `L_a`'s product/activity or editing an unpublished source item to `done` reduces pre-dedupe count to 0, letting replay bypass the submitted check.                                                                                                                                                                                            |
| Ignore `existingExecution.records` that match neither current source nor target rows                                  | **Attribution gap on double delete**: `CarryOverRecord` stores row IDs without `authorId`/`reportSectionId`. Ignoring an unattributable record could exclude a previously carried submitted author; failing closed to all target authors removes the gap without a DB migration.                                                                                                                                                                               |
| Filter empty source sections **before** `assertUniqueCarriedAuthors`                                                  | **Weakens structural integrity**: duplicate source sections for the same author with zero carryable rows would silently pass instead of throwing `CarryOverDomainError`.                                                                                                                                                                                                                                                                                       |
| Pass `targetSections = []` to `writeCarryOver` or skip `writeCarryOver` on 0 participants                             | Passing `[]` throws `ReportSectionNotFoundError` in `requirePrimaryTargetSection`; skipping `writeCarryOver` bypasses the transactional `lockCurrentEditableReport` check and `CarryOverExecution` recording.                                                                                                                                                                                                                                                  |

## Preserved Load-Bearing Invariants

- **Period dual-state editability**: `CarryOverService` pre-check and `writeCarryOver` `lockCurrentEditableReport` remain unchanged.
- **Submitted gate ahead of replay**: `writeCarryOver` locks selected target sections `FOR UPDATE` and rejects any `submitted` section with `CarryOverConflictError` before `tx.carryOverExecution.findFirst`.
- **Race safety**: A participant submitting between pre-check and transaction lock is rejected with `CarryOverConflictError`, persisting zero executions, records, items, decisions, or version bumps.
- **Unresolved decisions & section versions**: Unresolved decisions with attached parents keep participant status and clone behavior; `ReportSection.version` increments exactly once per section only when `insertedItems + insertedDecisions > 0`.
- **No rollout / migration impact**: No Prisma schema, shared Zod schema, tRPC router, or UI changes.
