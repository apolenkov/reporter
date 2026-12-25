## Why

The admin screens still drop work or leave a dead end in a few places. Period
lists and the stage assignment editor refuse to load with a bare message and no
retry, and show a text placeholder instead of the shared loading skeleton.
Settings and AI tabs drop typed input when a section changes, Save actions stay
available when nothing changed, and the AI selection guard compares against a
URL feature key that may be absent, so it can treat the resolved feature as a
different one. Settings also ask a false discard question after an edit is
returned to its saved value, and an invalid value in a disabled period field
cannot be saved away. A phone dialog loses its focus target and reopen responses
share one note between requests. On a phone the admin search and Filters button
still take two rows, an empty position lost its desktop dash, and column labels
scroll out of sight on a long user list. Two tables have no caption for a screen
reader.

## What Changes

- The active and archived period lists and the stage assignment editor use the
  shared admin loading skeleton while loading and the shared error block with a
  working Retry action when the read fails.
- Settings, AI Provider and prompt draft forms disable Save while there are no
  changes and explain why; first provider setup and re-saving a failed provider
  revision keep Save available. Settings only ask to discard real differences,
  and an invalid value in a disabled period field can still be saved and reset
  to the saved window.
- Switching to another Settings section with unsaved input asks for
  confirmation before dropping it, and a phone returns focus to its section
  picker after the confirmation closes.
- The AI screen asks for confirmation only when a tab or another feature would
  drop unsaved provider or prompt edits, using the resolved selected feature
  even when the URL omits its key.
- Reopen response notes are kept separately for every request: switching or
  cancelling a response form keeps each request's note, and a successful
  response clears only its own note.
- On phones the admin header search and Filters button sit in one row; a user
  card omits an empty position while desktop widths keep its dash.
- The users table header stays in view while scrolling inside a height-limited
  scroll area that never switches to overflow-visible. Sorting is not added.
- The Failed Jobs and Action Log tables expose a screen-reader caption.

## Non-goals

- Sorting the users table or any other admin list.
- Changing queue messages, response semantics or server procedures.
- Adding a browser-native prompt in place of the shared confirmation dialog.

## Impact

- Web only: admin, period, organization and review features, the Settings
  screen, shared admin feedback states and the ru/en dictionaries.
- Specs: `period-lifecycle-ui`, `admin-stage-assignment`, `admin-settings-ui`,
  `ai-provider-admin-layout`, `reopen-requests`, `admin-navigation-responsive`,
  `admin-action-log-details`, `queue-reliability-monitoring`.
