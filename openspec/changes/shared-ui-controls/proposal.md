## Why

Each screen draws its own buttons, fields, dialogs and tables: 238 plain `<button>` elements in 146 files. Sizes, corners and states differ, a save button is disabled without a reason, some dialogs lose focus on close, and errors disappear after five seconds.

## What Changes

- `packages/ui` owns the button, field, input, select, switch, dialog frame, table, empty state and error state.
- A form names what is missing at the field after the first attempt to save and moves focus there. A server refusal stays inside the dialog.
- A dialog keeps its title and actions in view and returns focus to the control that opened it.
- An error notification stays until it is closed. Notifications move to the bottom of the screen, away from the menu.
- First users: the four admin entity dialogs, confirmations, retained drafts, reminders, the users table and load errors. The other screens follow in the same change.

## Non-goals

- The Settings → Periods form, whose Save stays disabled while a bounds error is visible next to the field.
- New dependencies, API, schema or data changes.

## Impact

`packages/ui`; `apps/web/src/shared/ui`; features that adopt the components; `DESIGN.md`.
