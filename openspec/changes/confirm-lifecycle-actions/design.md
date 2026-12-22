## Data flow

Before: the report page and the lead form header read `weeklyReport.get` and pass submitted counts to their dialog. The Admin list passes a row label and dates to another dialog.

After: `weeklyReport.get` also returns `publicationReadiness` next to `publicationOmissions`. All entry points render the same publish dialog from that read model. The Admin list reads it by report id when its dialog opens.

## Decisions

1. **Readiness lives in `weeklyReport.get`.** It already carries the submitted totals and `publicationOmissions` for the roles that publish. A new procedure or extra columns in the period list would be a second definition of the same numbers.
2. **Totals cover every group.** A publication freezes all sections, so a head sees organization-wide totals without names, as `publicationOmissions` already does. The return-request queue stays scoped to the head's own group.
3. **Reviewed means approved.** `changes_requested` returns a submitted section to draft, so among submitted sections only a current approval counts. An approval of an older version does not.
4. **Confirm everywhere instead of Undo.** Product, activity and group archiving already confirm. One rule is easier to learn and does not touch the no-Undo rule for published records.
5. **A sent request is not withdrawn.** TanStack Query resumes a paused mutation on reconnect, so closing the dialog would not cancel it. The dialog stays and says that the action runs when the connection returns.
6. **The publish control stays focusable while ineligible.** It uses `aria-disabled` with its existing click guard. A natively disabled button cannot receive the returned focus.

## Invariants

The period dual state, the lifecycle compare-and-set, the role builders and the destructive guard are unchanged. The focus hand-off after a successful publish or reopen keeps its rule: it takes only dropped focus.

## Rollout

The new read-model field is optional. A client that does not receive it shows the submitted counts and says that review data is unavailable, never zero.
