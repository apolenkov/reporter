## Data flow

Before: the report page and the lead form header read `weeklyReport.get` and pass submitted counts to their dialog. The Admin list passes a row label and dates to another dialog.

After: `weeklyReport.get` also returns `publicationReadiness` next to `publicationOmissions`. All entry points render the same publish dialog from that read model. The Admin list reads it by report id when its dialog opens.

## Decisions

1. **Readiness lives in `weeklyReport.get`.** It already carries the submitted totals and `publicationOmissions` for the roles that publish. A new procedure or extra columns in the period list would be a second definition of the same numbers.
2. **Totals cover every group.** A publication freezes all sections, so a head sees organization-wide totals without names, as `publicationOmissions` already does. The return-request queue stays scoped to the head's own group, so the dialog labels its counts as covering every group.
3. **Reviewed means approved.** `changes_requested` returns a submitted section to draft, so among submitted sections only a current approval counts. An approval of an older version does not.
4. **Confirm everywhere instead of Undo.** Product, activity and group archiving already confirm. One rule is easier to learn and does not touch the no-Undo rule for published records.
5. **A sent request is not withdrawn.** TanStack Query resumes a paused mutation on reconnect, so closing the dialog would not cancel it. The dialog stays and says in one line that the action runs when the connection returns and cannot be cancelled there.
6. **The publish control stays focusable while ineligible.** It uses `aria-disabled` with its existing click guard. A natively disabled button cannot receive the returned focus.

## Overlap with other specifications

- `lead-weekly-v4-flow` is the only other active change that touches a shared capability, `lead-status-overview-actions`. It modifies the card action row; this change adds a separate requirement for the delete confirmation. The two can be archived in either order. Both keep published records non-deletable and neither offers Undo for them. The v4 implementation will rebuild the same Overview components, so whichever lands second rebases its code.
- `ci-production-build` and `ci-pull-request-checks` share no capability with this change.
- `lead-form-write-actions` required the revoke failure as a toast. That requirement is modified here, because the reason moves into the dialog.
- `admin-dialog-focus-management` closes the users delete confirmation after a failure. That stays: the outcome contract names the confirmations it covers.
- `head-report-visibility` keeps the publish control disabled without a submitted section. `aria-disabled` with the click guard is that disabled state, as `report-toolbar-layout` already does for unavailable Fill from and Report chat controls.

## Invariants

The period dual state, the lifecycle compare-and-set, the role builders and the destructive guard are unchanged. The focus hand-off after a successful publish or reopen keeps its rule: it takes only dropped focus.

## Rollout

The new read-model field is optional. A client that does not receive it shows the submitted counts and says that review data is unavailable, never zero.
