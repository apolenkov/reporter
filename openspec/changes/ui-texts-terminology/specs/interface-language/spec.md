## ADDED Requirements

### Requirement: Russian counts, dashes and action names read correctly

A Russian message that puts a noun after a number MUST choose the noun form by
that number. A dash MUST be tied to the preceding word with a non-breaking space
in every Russian dictionary file. Server refusals MUST name the AI provider, the
PDF download and opening a period again with the same words as the screens.

#### Scenario: A count ends in one

- **WHEN** a message shows a count or a limit of 21 before a noun
- **THEN** the noun takes the form that agrees with 21

#### Scenario: A dictionary text has a dash

- **WHEN** a Russian dictionary file holds a dash after a word
- **THEN** the space before the dash is non-breaking

### Requirement: An empty week names the next step

The editable empty state of this week and of next week MUST say that the Add item
action creates the first item.

#### Scenario: A lead opens an empty editable week

- **WHEN** a week has no items and can be edited
- **THEN** its empty state names the Add item action
