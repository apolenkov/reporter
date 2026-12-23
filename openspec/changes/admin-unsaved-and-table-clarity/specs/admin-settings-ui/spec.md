## ADDED Requirements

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
