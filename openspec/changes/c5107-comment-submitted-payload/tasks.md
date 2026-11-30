# Tasks

- [x] 1. Spec delta for `record-comment-save-coordination` (C5107).
- [x] 2. RED: focused composer tests fail on the base — an over-limit raw draft
      with a fitting trimmed payload is rejected, and the counter reports the raw
      characters instead of the submitted ones.
- [x] 3. Validate, count and submit the trimmed draft value; the composer renders
      the submitted character count.
- [ ] 4. Six repository gates on the reviewed tree; independent review.
- [ ] 5. Native Enter+click double-submit mutation count (frozen
      `needs-evidence`) stays open.

## Same-tick submission (formerly w503-38-fix)

- [x] Spec delta for `record-comment-save-coordination` (TASK-503.38).
- [x] RED test: two same-tick submit clicks dispatch only one comment mutation.
- [x] Implement synchronous ref guard in `use-record-comment-state.ts`.
- [x] GREEN test: verify unit test passes and prevents double submit.
- [x] Run repository checks on worktree tree via `run-checks`.
