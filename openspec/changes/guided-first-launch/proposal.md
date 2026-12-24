## Why

An empty installation listed the four steps of the first launch, but its empty lists only said that there
was nothing to show. They did not say which button to press or whom to wait for, and a finished step was
still offered as a link.

## What Changes

- An empty Admin list carries the button that adds its first record, or the link to the earlier step it
  waits for. The periods section also reads the first-launch data.
- A finished step of the first launch is stated and not offered again.
- With no open period an Admin is sent to the first open step, not straight to the periods.
- An empty review queue, report history and slide deck name whom the reader waits for.
- Add buttons, search hints and search field names in Admin are worded the same way in every section.

## Impact

- Specs: `first-launch-guidance` (new), `admin-settings-ui` (the period dialog is named by its new title).
- Code: Admin, the dashboard queue, report history, slides, the no-period page.
