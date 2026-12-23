## ADDED Requirements

### Requirement: Forms explain what blocks saving

A form built on the shared field components MUST keep Save available while required data is missing. An attempt to save MUST show an error at every invalid field, link it to the field for assistive technology and focus the first one. A refusal from the server MUST appear inside the open dialog and keep the entered values.

#### Scenario: A required field is empty

- **WHEN** a user activates Save in a user, product, group or activity dialog with an empty required field
- **THEN** no request is sent
- **AND** the first invalid field has focus and its error in its description

#### Scenario: The server refuses the save

- **WHEN** the save request fails
- **THEN** the dialog stays open with the entered values and shows the reason

### Requirement: Shared dialogs keep their frame and focus

A shared dialog MUST keep its title and actions visible while its body scrolls, MUST fit a 360 CSS pixel viewport, and MUST return focus to the control that opened it.

#### Scenario: A long form opens on a phone

- **WHEN** the form is taller than the viewport
- **THEN** only the dialog body scrolls and Save stays reachable

### Requirement: Errors outlast the moment they appear

An error notification MUST stay until the user closes it, unless its caller sets a duration. Other notifications close on their own. Notifications MUST appear at the bottom of the viewport.

#### Scenario: A save fails while the user looks away

- **WHEN** an error notification appears and five seconds pass
- **THEN** it is still visible and has a labelled close button

### Requirement: A busy action keeps its place

A shared button MUST keep focus while its action runs, show progress, report `aria-busy` and ignore further activation.

#### Scenario: A user presses Save twice

- **WHEN** the second press arrives before the first request settles
- **THEN** exactly one request is sent and focus stays on the button
