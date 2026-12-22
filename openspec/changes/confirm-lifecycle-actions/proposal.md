## Why

One stray click signs a colleague out or archives a period, and a week can be published while the confirmation says nothing about unreviewed sections or a lead who asked for the section back. Confirmations also close before the server answers, so a refusal or a lost connection leaves no explanation, and two texts promise notifications the product never sends.

Evidence: `user-row-actions.tsx` and `periods-tab.tsx` mutate on click; `publish-lock-button.tsx`, `dashboard-revoke-all-control.tsx`, `revoke-lead-button.tsx` and `use-lead-form-revoke.ts` close the dialog before sending; `periods-tab-dialogs.tsx` passes only a label and dates to its publish dialog; `email-reminder.processor.ts` sends deadline and escalation letters only.

## What Changes

- Deactivating a user and archiving a period (Admin list and report page) ask for confirmation in the shared dialog, as product, activity and group archiving already does.
- Publishing uses one confirmation on the report page, in the lead form header and in the Admin list. It states submitted sections, approved sections, open return requests and unfinished records left out.
- Publish, reopen-period and revoke confirmations stay open until the server answers, show the failure inside with Retry, and say when they wait for a connection. This reverses the close-before-publish ordering in `head-report-visibility`.
- Losing publish eligibility still retires an unsent confirmation, and focus returns to the publish control.
- Deleting a record from the lead Overview uses the shared delete dialog.
- Dialog texts stop promising letters and an undo that do not exist.

## Non-goals

- Input dialogs, their discard guard and the session provider.
- Button components and design tokens.
- Sending letters about return decisions or revocations.
- An immediate action with Undo for records of a published report.
- Offline notices for review verdicts and for answering return requests.

## Impact

- Specs: `head-report-visibility`, `period-lifecycle-ui`, `shared-confirm-delete-dialog`, `admin-user-identity-integrity`, `head-dashboard-clarity`, `lead-form-write-actions`, `reopen-requests`, `lead-status-overview-actions`.
- API: `weeklyReport.get` gains optional `publicationReadiness` totals for head and admin on a live report. No migration and no new procedure.
- Web: shared confirmation dialog, period, dashboard, admin, lead report and dictionaries.
