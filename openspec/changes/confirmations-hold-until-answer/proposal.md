## Why

Archiving a group, a product or an activity and changing the state of an assistant prompt closed the confirmation at
once. When the server refused, the reader saw a short toast over a page that no longer showed what had been asked, and
a retry meant finding the record again. The rule that a confirmation stays open until the server answers already
exists; these actions were outside it. The one-status rule also left open what a co-owner does to the lead's slides.

## What Changes

- The confirmations that archive a group, a product or an activity stay open until the answer, show the reason of a
  refusal inside and offer a retry.
- The development reset checks migrations and replaces rows without dropping the schema. Its dialog keeps the
  buttons in place during pending and failure, with a localized warning and Retry.
- The confirmations of the assistant prompt actions follow the same contract.
- The offline status of the reopen request uses the same words as the other confirmations.
- The status rule names the one difference by design: slides add the statuses of co-owners, the lead's overview does
  not.

## Non-goals

- Changing API, schema, permissions or the texts of the refusals themselves.
- Changing what the slides show in either visibility mode.

## Impact

- Specs: `destructive-db-guard` (ADDED), `shared-confirm-delete-dialog` (MODIFIED), `status-risk-unification` (ADDED).
- Code: the development reset router, seed cleanup, role switcher, the catalog tabs of the administration panel, the assistant prompt settings, the reopen request dialog.
