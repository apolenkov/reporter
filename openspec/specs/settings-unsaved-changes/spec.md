# settings-unsaved-changes Specification

## Purpose

Keep Settings sub-tab forms honest about unsaved work: preserve in-progress edits through reseeds and concurrent draft mutations, disable Save until something really changed, and ask before a changed section is left.

## Requirements

### Requirement: Settings Sub-Tab Forms Preserve Unsaved Edits and Report Revalidation Failures Distinctly

A Settings sub-tab form MUST NOT overwrite an in-progress edit when its
local draft state is reseeded from a server query: the reseed MUST run only
when the form is not currently dirty (no unsaved local changes since the
last seed or save). This applies to every draft-holding Settings sub-tab —
Identity, Notifications, Periods, and Reminders. After the settings mutation
itself succeeds and its post-save landing-page revalidation
(`/api/revalidate-org`) fails or throws, the UI MUST still report the
settings save as successful (the underlying data write already happened)
AND MUST surface a distinct revalidation-failure signal, so a stale
landing-page cache is never reported as a fully clean save.

#### Scenario: Background refetch does not clobber an in-progress edit

- **WHEN** an admin is mid-edit in the Settings → Identity short-name or
  full-name field, has not yet saved, and the underlying organization query
  refetches in the background (e.g. on window refocus)
- **THEN** the admin's unsaved input in the field is not overwritten by the
  refetched server value

#### Scenario: Background refetch does not clobber unsaved Notifications edits

- **WHEN** an admin is mid-edit in the Settings → Notifications
  from-email field, has not yet saved, and the settings query refetches in
  the background
- **THEN** the admin's unsaved input is not overwritten by the refetched
  server value

#### Scenario: Background refetch does not clobber unsaved Periods or Reminders edits

- **WHEN** an admin is mid-edit in any Settings → Periods field (e.g.
  deadline days, grace period) or the Settings → Reminders default-timezone
  select, has not yet saved, and the settings query refetches in the
  background
- **THEN** the admin's unsaved input is not overwritten by the refetched
  server value

#### Scenario: Save succeeds while landing-page revalidation fails

- **WHEN** an admin saves the Identity or Notifications sub-tab, the
  underlying settings mutation succeeds, and the subsequent
  `/api/revalidate-org` call returns a non-2xx response or throws
- **THEN** the UI still shows its normal saved-success toast (the data write
  succeeded)
- **AND** the UI additionally shows a distinct revalidation-failure
  toast or log, so the admin knows the landing page cache may be stale
- **AND** a thrown `/api/revalidate-org` fetch never causes a successful
  save to be reported only as an error, with no success toast

#### Scenario: A legitimate server-side change reseeds a clean form

- **WHEN** any draft-holding Settings sub-tab form (Identity, Notifications,
  Periods, Reminders) has no unsaved edits (freshly loaded, or right after
  its own save completed) and the source query's data changes
- **THEN** the form fields update to reflect the new server values

#### Scenario: Correcting one invalid field preserves focus

- **WHEN** an administrator corrects one of multiple invalid Period Policy fields
- **THEN** focus stays in the edited field and Save remains blocked for other active errors

#### Scenario: Independent period-policy fields change before the next render

- **WHEN** an administrator changes period length to 14 days and grace period to 48 hours before the form rerenders
- **THEN** both committed values remain in the same unsaved period-policy draft
- **AND** neither field change restores the other field's earlier value

### Requirement: A pending settings save owns its visible draft

Identity, Notifications, Periods and Reminders settings forms MUST disable their
editable controls while their own save is pending. An edit handler MUST NOT reset
an in-flight mutation and allow an earlier save to clear newer input.

#### Scenario: Settings save is pending

- **GIVEN** a settings form submits its current draft
- **WHEN** the save has not settled
- **THEN** its editable controls and repeated save action are disabled
- **AND** the submitted values remain visible

#### Scenario: Settings save fails

- **WHEN** the pending settings save fails
- **THEN** the controls become editable again
- **AND** the draft remains available for correction or retry

### Requirement: Concurrent settings draft mutations preserve every edited field

Settings draft edits in the Periods form MUST merge into the latest draft state.
A toggle or field change MUST NOT rebuild the draft from a value captured at
render time, so a mutation applied in the same tick as another mutation keeps
both edits in the saved patch.

#### Scenario: Concurrent settings draft mutations preserve toggle state

- **GIVEN** the Periods form shows the committed unified activity view as off
- **WHEN** a numeric period field edit and the unified activity view toggle are
  applied in the same tick
- **THEN** the draft holds both the numeric value and the toggled value
- **AND** saving submits both values in the period-policy patch

### Requirement: Settings forms disable Save when nothing changed

Every Settings sub-tab form (Identity, Notifications, Periods and Reminders)
MUST keep its Save action unavailable while its current values equal what is
already saved and no edit is pending, and MUST expose a short reason that nothing
changed. After an edit the Save action becomes available again when the draft
is valid and differs from the saved values; returning an edited value to the
saved value clears the unsaved state again. A raw invalid value in the disabled
reopen-window field counts as a pending edit while it differs from the saved
window: Save remains available when the rest of the policy matches the saved
values, and a successful save reuses the last saved window. A successful save
returns the action to the unchanged state without re-enabling it.

#### Scenario: Identity opens unchanged

- **WHEN** an admin opens Settings → Identity with valid stored values and
  changes nothing
- **THEN** the Save action is disabled
- **AND** the form explains that there are no changes to save

#### Scenario: Another Settings form opens unchanged

- **WHEN** an admin opens Settings → Period rules, Timezone or Notifications
  without editing
- **THEN** its Save action is disabled with the same no-changes reason

#### Scenario: An edit enables Save

- **WHEN** the admin changes a valid field in an unchanged Settings form
- **THEN** the Save action becomes enabled

#### Scenario: A save succeeds

- **WHEN** a Settings Save succeeds
- **THEN** the form returns to the unchanged state with Save disabled

#### Scenario: An edit returns to the saved value

- **WHEN** the admin edits a Settings field and then restores its saved value
- **THEN** the Save action is disabled again with the no-changes reason

#### Scenario: Saving clears an invalid value in the disabled reopen window

- **GIVEN** the Period rules form holds an invalid `999` in the reopen window
  field while the reopen toggle is off, matching the rest of the saved policy
- **WHEN** the admin saves and the server keeps the same settings reference
- **THEN** Save is available and sends the last valid saved window
- **AND** the field shows that saved window again without an error

### Requirement: Leaving a changed Settings section asks first

Switching the active Settings section through the desktop tab list or the phone
section picker MUST ask for confirmation when the current draft differs from the
saved values. Input that was edited and then returned to its saved value MUST NOT
count as unsaved input. Cancelling the confirmation MUST keep the current section
and its input. Confirming MUST switch to the requested section and discard the
old input. Following a link out of Settings MUST ask the same way, and closing
or reloading the page MUST trigger the browser's own question. An unchanged section MUST switch without a question. On a phone, a
closed discard confirmation MUST return focus to the section picker.

#### Scenario: Switch away from typed input

- **GIVEN** an admin typed into a Settings field without saving
- **WHEN** the admin selects another Settings section
- **THEN** a confirmation dialog asks before discarding the changes
- **AND** the section does not change while the dialog is open

#### Scenario: Keep editing after the confirmation

- **WHEN** the admin cancels the discard confirmation
- **THEN** the current section stays active
- **AND** the typed value is still present

#### Scenario: Discard and switch

- **WHEN** the admin confirms the discard confirmation
- **THEN** the requested section becomes active

#### Scenario: Switch from an unchanged section

- **WHEN** the admin selects another Settings section without unsaved input
- **THEN** the section switches immediately without a dialog

#### Scenario: Follow a link out of Settings

- **GIVEN** an admin typed into a Settings field without saving
- **WHEN** the admin follows a link to another admin tab or page
- **THEN** a confirmation dialog asks before leaving
- **AND** staying keeps the typed value

#### Scenario: Edit returned to saved value does not ask

- **GIVEN** the admin edited a Settings field and restored its saved value
- **WHEN** the admin selects another Settings section
- **THEN** the section switches immediately without a dialog

#### Scenario: Dismiss the discard dialog on a phone

- **GIVEN** an admin on a viewport below 768px has unsaved Settings input
- **WHEN** the admin selects another section and keeps editing in the dialog
- **THEN** the dialog closes
- **AND** focus returns to the phone section picker
