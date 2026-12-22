## ADDED Requirements

### Requirement: Overview deletion uses the shared delete dialog

Deleting an item, a next step, a risk or a decision from the Report Overview MUST
ask in the shared delete dialog, with the record text as its preview and the
destructive tone on the confirm action. Cancel MUST have initial focus, and
cancelling MUST return focus to the Delete control that opened the dialog. A
record from a published report MUST stay non-deletable and MUST NOT open it.

#### Scenario: A lead deletes an item

- **WHEN** the lead activates Delete on an editable item and confirms
- **THEN** the item is removed once through the canonical draft path

#### Scenario: A lead cancels the deletion

- **WHEN** the lead cancels the dialog
- **THEN** the record is unchanged and focus is on its Delete control

#### Scenario: The record was published

- **WHEN** a carried record comes from a published report
- **THEN** its Delete control is unavailable with the reason and no dialog opens
