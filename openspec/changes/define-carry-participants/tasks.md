## Contract & Boundary Tests (this change)

- [x] Author OpenSpec proposal, design (including unsafe-criteria analysis), spec delta, and tasks in `openspec/changes/define-carry-participants/`.
- [x] Add `apps/api/src/modules/carry-over/carry-over-2/carry-over.participants.test.ts` with one failing D2 example and green negative/preservation checks.

## API Implementation (follow-up)

- [x] Expose existing execution records from `CarryOverRepository` (backing `CarryOverPrismaRepository` via existing `readExecutionByDedupeKey`, no new SQL query or schema change).
- [x] Add pre-dedupe participant classification in `apps/api/src/modules/carry-over/carry-over-plan.ts` and replay-record attribution (with fail-closed unattributable fallback) in `apps/api/src/modules/carry-over/carry-over-2/carry-over-participants.ts`.
- [x] Update `CarryOverService.executeCarryOver` in `apps/api/src/modules/carry-over/carry-over-2/carry-over.service.ts` to run `assertUniqueCarriedAuthors` on all `source ∩ target`, select participants or draft anchors (failing closed if all matched targets are submitted), run `assertNoSubmittedTarget` on the selected set, and pass that exact set to `saveCarryOver`.
- [x] Preserve the write gates and version rules. Resolve concurrent execution and dedupe-index races from the stored target row IDs. Verify that a bystander cannot be returned as the owner of the winning row.

## Verification

- [x] `pnpm --filter @weeklyreport/api exec vitest run src/modules/carry-over/carry-over-2/carry-over.participants.test.ts src/modules/carry-over/auto-carry-over.test.ts --maxWorkers=2`
- [x] `pnpm spec:check`
- [ ] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm build`
