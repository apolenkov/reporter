# Change: lead-form-plain-choices

## Why

The lead form asked for choices that readers could not use: a priority number, a status picked by
hand that no risk explained, a record window that hid most fields, and rows of buttons for last
week's work. Each is now one plain choice or no choice at all.

## What Changes

- Priority is one checkbox without a number; the stored rank is unchanged.
- Only complete risks raise a status. A red or yellow mark without a risk gives no status, readers
  see "Unknown: no risk recorded", and submission sends every mark as on track.
- The column determines the week. A separate arrow moves a saved record.
- The item, risk and decision editors share a grid, a surface and a save bar.
  Unsaved edits remain protected when a dialog closes.
- Lead sign-in chooses the latest eligible open period even for reports created together.
  An unavailable previous plan is explained once on the carry tab.
- The `Last week` tab lists all unanswered work together, newest week first. A row offers five
  answers. Marked rows share the three answers that need no individual reason. Each answer saves
  immediately. A failed batch stops on the affected row and keeps the remaining marks.
- A finished save does not move the cursor from another field.
- The unit header keeps status and counts under the name and says what is missing in words.
- The signed-in menu identifies the build without growing the header or fetching metadata.

## Non-goals

The schema, API contract and stored ranks are unchanged. Published weeks keep their frozen statuses.

## Impact

Active week selection for leads, web lead form, slides, head surfaces, printed report and browser scenarios.
