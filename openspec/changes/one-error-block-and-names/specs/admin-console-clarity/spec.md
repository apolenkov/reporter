## ADDED Requirements

### Requirement: One name per admin action

The system SHALL name adding a record “Add <record>” in the tab header, the dialog or form title, its submit button and
the empty state, and SHALL label the search fields of users, groups, products and activities “Search <records>”.

#### Scenario: Adding a period or a reminder

- **WHEN** an administrator opens the periods or the reminders tab
- **THEN** the action reads “Add period” or “Add reminder” everywhere it appears

### Requirement: One failure block with retry

The system SHALL show a failed load that can be repeated with the shared error state, compact inside a list or a
section, keeping the reason text, the alert role and the focus move to the retry button.

#### Scenario: A further page of reopen requests fails

- **WHEN** loading the next page fails
- **THEN** a compact error state announces the reason and focus moves to its retry button

### Requirement: An empty required field is named on Save

The system SHALL keep Save available in the product feedback and organization name forms with a changed, empty required
field, show the error at that field, move focus to it and send nothing.

#### Scenario: Saving an empty name

- **WHEN** an administrator clears an organization name and presses Save
- **THEN** the field says it has to be filled in and nothing is saved

### Requirement: Unsaved period changes are not dropped silently

The system SHALL ask before Cancel, Escape or a click outside drops changed fields of a new or an existing period.

#### Scenario: Closing a changed existing period

- **WHEN** an administrator changes a field of an existing period and presses Cancel
- **THEN** the system asks whether to discard the changes

### Requirement: Leaving with a list of unsaved edits asks first

The system SHALL ask before a link leaves the page while edits that a newer version replaced are listed.

#### Scenario: Staying on the page

- **WHEN** the author clicks a link and chooses to stay
- **THEN** the list of unsaved edits stays

#### Scenario: Switching the view of the same report

- **WHEN** the author follows a link to another view of the same report
- **THEN** nothing is asked and the list stays

### Requirement: The archive switch hint leaves the period picker free

The system SHALL open the hint of the archive switch below the switch.

#### Scenario: Pointing at the switch on a narrow screen

- **WHEN** the pointer rests on the archive switch
- **THEN** the hint opens below it and the period picker above stays visible
