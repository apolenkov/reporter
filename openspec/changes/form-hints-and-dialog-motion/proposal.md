## Why

Some forms still differ from the shared ones. Checkboxes, the search field and
the period field labels carry their own copies of the shared styles, required
texts in feedback and review windows have no required mark, saving an empty
feedback text or organization name only greys the button without saying why, and
three lists appear at once while the other layers ease in.

## What Changes

- A shared `Checkbox` joins the shared controls; screens use it, the shared
  `Input` for search and the shared `Field` for the period fields.
- Required feedback texts and the reason for returning a report carry the shared
  required mark.
- Editing, answering and dismissing a feedback record and saving the organization
  name keep the action available; an empty required text gets an error at the
  field and takes focus.
- The optional period fields carry the shared optional mark beside the label.
- The search results, the period list and the fill-from-week panel use the shared
  layer entrance, growing from the side of their trigger; reduced motion turns it
  off.

## Non-goals

- Two checkboxes of the period policy settings, reopening after publication and
  the unified activity view, stay their own.
- Radio buttons, API, schema and permissions do not change.

## Impact

- Specs: `ui-control-density`, `ui-foundation-tokens`.
- Web and shared UI controls, forms and their tests. No dictionary strings added;
  the separate optional mark of the period window is removed.
