## Why

A page without its content was a dead end: an old link gave two lines of text, a week that had not opened
looked like a broken link, and the same error showed twice. An ended session sent the reader to sign-in
without a word, and after the identity provider they landed on the home page instead of the page they had
asked for. A failed sign-in could show the raw answer of the server. A new installation did not say what to
do first.

## What Changes

- Every page without its content (not found, no access, no open period, a failed load, a sign-in error) has
  one layout: a title, one sentence and the next action.
- The sign-in page says that the session has ended and opens the requested page after sign-in.
- A failed sign-in after the identity provider opens the sign-in error page; the cause stays in the logs.
- The sign-in button stays when the session check fails, next to a repeat of the check.
- The hero shows one tagline per page load.
- Admin lists the steps of the first launch until they are done.

## Impact

- Specs: `page-states` (new), `landing-page-hero`, `saml-provisioning`.
- Code: `apps/web/src/shared/ui/feedback/page-state`, the sign-in page, the SAML callback, Admin.

## Recovery and navigation

Reuse the sign-in surface and known public reason codes. A missing page uses
the session's own report and history links. Keep the same quiet header across
roles, and put the Admin picker and alerts in one phone row above compact records.
