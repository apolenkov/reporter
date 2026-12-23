## ADDED Requirements

### Requirement: Forms use the shared checkbox, search field and labelled field

Screens MUST draw checkboxes with the shared `Checkbox`, the search field with
the shared `Input` and the period fields with the shared `Field`. Two
checkboxes of the period policy settings, reopening after publication and the
unified activity view, are not yet covered. An optional period field MUST carry
the shared optional mark beside its label, outside the field's name.

#### Scenario: A screen needs a checkbox

- **WHEN** a form renders a checkbox other than those two
- **THEN** it renders the shared `Checkbox`

### Requirement: Required texts are marked and a refused save says why

A required feedback text and the reason for returning a report MUST carry the
shared required mark. Saving an edited feedback record or the organization name,
and answering or dismissing a feedback record, with an empty required text MUST
NOT only disable the button: the field MUST show an error and take focus, and
nothing MUST be sent.

#### Scenario: A required text is empty on Save

- **WHEN** a person leaves a required text empty and activates its action
- **THEN** the field shows that it must be filled in and receives focus
- **AND** no change is sent
