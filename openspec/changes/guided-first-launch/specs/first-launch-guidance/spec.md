## ADDED Requirements

### Requirement: An empty Admin list says what to do now

An empty list of groups, users, products, activities or active periods MUST offer one control: the button
that adds the first record, or, while an earlier step it depends on is still open, the link to that step.
A finished step of the first launch MUST NOT be offered again.

#### Scenario: Products before any group

- **WHEN** an Admin opens the empty product list and no reporting group exists
- **THEN** the list links to creating a group
- **AND** it has no button that adds a product

#### Scenario: The earlier steps are done

- **WHEN** a group and an active Reporter exist and no product does
- **THEN** the empty product list offers to add a product
- **AND** the finished steps in the first-launch list are not links

#### Scenario: No period is open in an unfinished installation

- **WHEN** an Admin opens a report page and no reporting group exists
- **THEN** the page links to creating a group instead of opening a period

### Requirement: Other roles learn whom they wait for

An empty review queue, an empty report history and a slide deck without a period MUST name the role whose
action fills them.

#### Scenario: A Head sees an empty queue

- **WHEN** a Head opens the dashboard and the period has no Reporters
- **THEN** the queue says that an Admin adds them

### Requirement: Admin words the same control the same way

Buttons that add a record MUST read "Add" followed by the record, and search hints MUST read "Search"
followed by the records, in both languages and in every Admin section.

#### Scenario: Periods and reminders

- **WHEN** an Admin opens periods or reminders
- **THEN** the buttons read "Add period" and "Add reminder"
