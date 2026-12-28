# Change: lead-form-plain-choices

## Why

The lead form asked for choices that readers could not use: a priority number, a status picked by
hand that no risk explained, a record window that hid most fields, and rows of buttons for last
week's work. Each is now one plain choice or no choice at all.

## What Changes

- Priority is one checkbox without a number; the stored rank is unchanged.
- Only complete risks raise a status. A red or yellow mark without a risk gives no status, readers
  see "Unknown: no risk recorded", and submission sends every mark as on track.
- A record opens as a centred dialog with every field; discarding any change asks first.
- The `Last week` tab lists all unanswered work together, newest week first. A row offers five
  answers. Marked rows share the three answers that need no individual reason. Each answer saves
  immediately. A failed batch stops on the affected row and keeps the remaining marks.
- A finished save does not move the cursor from another field.
- The unit header keeps status and counts under the name and says what is missing in words.
- The signed-in menu identifies the build without growing the header or fetching metadata.

## Non-goals

No schema, API or stored-rank change; published weeks keep their frozen statuses.

## Impact

Web lead form, slides, head surfaces and printed report; browser scenarios.
