## ADDED Requirements

### Requirement: Admin CRUD dialogs MUST ask before they drop changed input

The user, group, product, activity and period dialogs MUST ask for confirmation
when Escape, a click outside, the close control or Cancel would drop input that
differs from the values the dialog opened with. Unchanged input MUST close at
once. While a save is in flight, dismissal MUST have no effect.

#### Scenario: Changed input is about to be dropped

- **GIVEN** an admin changed a field in an open admin dialog
- **WHEN** the admin presses Escape, clicks outside or chooses Cancel
- **THEN** the dialog asks whether to discard the changes
- **AND** choosing to keep editing leaves every typed value in place

#### Scenario: Nothing was changed

- **WHEN** the admin dismisses a dialog whose values equal the opening ones
- **THEN** the dialog closes without a question

### Requirement: Group products MUST be written only on Save

The group dialog MUST keep attached and detached products as unsaved input and
MUST send them after the group itself is saved. Cancel MUST leave the group's
products unchanged. When a product is refused, the dialog MUST stay open with the
choice and name the reason, and the next Save MUST send the choice again.

#### Scenario: Cancel after a product was unchecked

- **GIVEN** a product attached to the group is unchecked in the dialog
- **WHEN** the admin cancels and discards the changes
- **THEN** no request is sent and the product stays attached

#### Scenario: A product is refused after the group was saved

- **WHEN** the server refuses one of the changed products
- **THEN** the message says that the group is saved and its product list is not complete
- **AND** the dialog keeps the choice for another Save
