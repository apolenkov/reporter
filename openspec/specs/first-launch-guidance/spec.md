# first-launch-guidance Specification

## Purpose

Tell an empty start what to do or whom to wait for: empty lists carry the
button that creates the first record or the link to the earlier step, a
finished launch step is stated rather than offered again, and repeated controls
are worded the same way in every section.

## Requirements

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

#### Scenario: The periods section does not have the first-launch data

- **WHEN** an Admin opens periods and the first-launch data is still loading or has failed
- **THEN** the empty list offers neither a button nor a step
- **AND** after a failure the section says so and offers a retry, while the period list stays usable

#### Scenario: No period is open in an unfinished installation

- **WHEN** an Admin opens a report page and no reporting group exists
- **THEN** the page links to creating a group instead of opening a period

#### Scenario: No period is open and the first-launch data is unknown

- **WHEN** an Admin opens a report page with no open period and the first-launch data is still loading or has failed
- **THEN** the page states that no period is open and links to the history
- **AND** it does not advise opening a week and offers no step

### Requirement: Other roles learn whom they wait for

An empty review queue, an empty report history and a slide deck without a period MUST name the role whose
action fills them. A reader who fills a queue or a history MUST be told that step and offered the way
to it instead.

#### Scenario: A Head sees an empty queue

- **WHEN** a Head opens the dashboard and the period has no Reporters
- **THEN** the queue says that an Admin adds them

#### Scenario: The queue has not loaded

- **WHEN** the review or the activity behind the queue is still loading or has failed and no row is listed
- **THEN** the queue does not say that the period has no Reporters
- **AND** it names no one to wait for and offers no first-launch step

#### Scenario: A lead has no report history

- **WHEN** a lead opens an empty report history
- **THEN** it says that entries appear once an Admin opens the week and the lead starts the report
- **AND** it links to the lead's current report

#### Scenario: A Head has no report history

- **WHEN** a Head opens an empty report history
- **THEN** it says that entries appear once the Head publishes a week
- **AND** it links to the Head's current report

#### Scenario: An Admin has no report history in an unfinished installation

- **WHEN** an Admin opens an empty report history and a first-launch step is open
- **THEN** the history links to that step

#### Scenario: The first-launch data of an empty queue or history has failed

- **WHEN** an Admin opens an empty review queue or report history and the first-launch data has failed to load
- **THEN** it offers a retry and no first-launch step

#### Scenario: A viewer has no report history

- **WHEN** a viewer opens an empty report history
- **THEN** it says that entries appear once the Head publishes a week
- **AND** it offers no action

### Requirement: Admin words the same control the same way

Buttons that add a record MUST read "Add" followed by the record, and search hints MUST read "Search"
followed by the records, in both languages and in every Admin section.

#### Scenario: Periods and reminders

- **WHEN** an Admin opens periods or reminders
- **THEN** the buttons read "Add period" and "Add reminder"
