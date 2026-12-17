## Why

Automatic carry-over can race with publication: the write transaction re-checks editability and rejects the write with a carry-over conflict. The automatic path treats that conflict as a fault, so it repeats the carry once and logs a warning, although the second attempt cannot succeed.

## What Changes

- The automatic path classifies the conflict "target period is no longer editable" as an expected outcome: one attempt, an info log, no warning.
- Other carry-over conflicts and unexpected faults keep their warning and their single retry.
- The transaction marks an editability rejection with a typed conflict reason. Other conflicts retain the default reason. The lock, rejection conditions, public messages and manual carry-over behavior stay unchanged.

## Impact

- Code: `apps/api/src/modules/carry-over/auto-carry-over.ts` and its unit test, the conflict type in `carry-over.service.ts` and the rejection in `carry-over.write-transaction.ts`.
- Spec: `carry-over-automation` gains one requirement for outcome classification.
