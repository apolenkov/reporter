# reporter-fast-entry Specification

## Purpose

Lets a Reporter land on the current report ready to type: the first empty This week line holds focus, units that need work are expanded, and a read-only report never moves focus into a control.

## Requirements

### Requirement: The Reporter lands ready to type

After sign-in, a Reporter with an editable current report MUST land on that report with no intermediate choice. The first empty This week entry line of the first unit MUST hold focus, and the units with unanswered plans or empty This week cells MUST be expanded. A read-only or missing report MUST NOT move focus into a control.

#### Scenario: A Reporter adds the first item of the week

- **WHEN** a Reporter signs in and types an item, then presses Enter
- **THEN** the item is saved in This week of the first unit
- **AND** the browser test counts at most two pointer clicks from the sign-in page to the saved item, the role choice included

#### Scenario: The week is already submitted

- **WHEN** a Reporter lands on a submitted report
- **THEN** focus stays on the page heading and no entry line is offered
