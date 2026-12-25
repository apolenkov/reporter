## Why

Admin tabs name the same action in different ways (“New period”, “New reminder” next to “Add user”), their search
fields are labelled in three styles, and several places draw their own failure block with a retry button.

## What Changes

- Adding a period or a reminder is called “Add period” / “Add reminder” in the header button, the dialog or form title,
  its submit button and the empty state.
- Search fields of users, groups, products and activities read “Search …”.
- Failure blocks with a retry use the shared error state, which gains a compact size, a slot for a second action and a
  handle for moving focus to the retry button.

- Edit mode of the period dialog asks about unsaved changes, covered by a test.
- A link that leaves the page asks first while the list of unsaved edits is shown.
- Feedback and organization name forms name an empty required field at the field on Save.
- The archive switch hint stops covering the period picker on a narrow screen.

## Impact

- `packages/ui` error state, admin, reopen queues, lead week page, dictionaries; report sections (list of unsaved edits, unload guard), organization and product
  feedback forms, the period publish control, the toolbar hint side. Russian and English texts change (“Add …”,
  “Search …”, the leave question of the unsaved edits list).
