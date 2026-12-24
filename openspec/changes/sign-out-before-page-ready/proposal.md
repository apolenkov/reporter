## Why

The Sign out button is on the page before its script is ready. A press in that moment did nothing: the person
could leave believing the session was over, on a shared computer too.

## What Changes

- Sign out is a real form that posts to the sign-out address, so the browser ends the session by itself while
  the script is not ready.
- Once the script is ready, it takes the same form over and keeps the progress, the single request and the
  refusal message as they are.

## Impact

- Specs: `session-endpoint-hardening`.
- Web: the sign-out button of the header and of the menu. The server already accepts a same-origin form.
