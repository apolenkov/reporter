## 1. Requirements and current behavior

- [x] 1.1 Specification deltas for the eight capabilities.
- [x] 1.2 Tests that record the current behavior of the affected actions.

## 2. Shared contract

- [ ] 2.1 Add optional `publicationReadiness` to the weekly report schema.

## 3. API

- [ ] 3.1 Count current approvals and pending return requests across all groups for head and admin on a live report, with a failing test first.

## 4. Web

- [ ] 4.1 Shared confirmation dialog: failure with Retry and the waiting-for-connection status.
- [ ] 4.2 One publish dialog for the report page, the lead form header and the Admin list; it stays open until the answer; eligibility loss returns focus to the control.
- [ ] 4.3 Reopen period, revoke one, revoke all and the lead form revoke stay open until the answer.
- [ ] 4.4 Confirm user deactivation and period archiving; archive controls use the neutral tone.
- [ ] 4.5 Overview record deletion uses the shared delete dialog.
- [ ] 4.6 Dialog texts in `ru` and `en`; every dictionary stays below 20,000 bytes.

## 5. Acceptance

- [ ] 5.1 `pnpm format:check`, `lint`, `typecheck`, `test`, `build`, `spec:check`.
- [ ] 5.2 Browser screenshots before and after at 320, 390, 768 and 1440, and axe without new violations.
