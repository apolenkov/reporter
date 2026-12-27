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
- The `Last week` tab offers one dropdown per row and one for the marked rows.
- A finished save does not move the cursor from another field.
- The unit header keeps status and counts under the name and says what is missing in words.

## Non-goals

No schema, API or stored-rank change; published weeks keep their frozen statuses.

## Impact

Web lead form, slides, head surfaces and printed report; browser scenarios.
