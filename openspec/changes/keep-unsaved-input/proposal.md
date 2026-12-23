## Why

A click past an admin window or Escape throws away everything typed there. The group window sends each product tick at once, so Cancel does not cancel it. A failed background session check replaces the whole page, with its unsaved text, by an error card. When the same report is edited in two tabs, one tab loses status, stage, priority and new records and says so for five seconds.

## What Changes

- User, group, product, activity, new-period and request-changes windows ask before Escape, a click outside or Cancel drops changed input.
- Products of a group are chosen in the form and sent on Save, after the group. If a product is refused, the window stays open with the choice.
- After the first successful session check, a later failure keeps the page. The first failure still blocks it.
- After a version conflict, the lead sees which edits were not saved until they close the list, and can copy each one or apply it again.

## Non-goals

- Extending the session or restoring input after a new sign-in: a separate change with its own security review.
- Look of buttons, fields and windows.

## Impact

- Specs: `admin-dialog-focus-management`, `session-hydration-error-scoping`, `lead-form-draft-orchestration`.
- Web only: admin dialogs, session provider, lead form draft. No API or schema change.
