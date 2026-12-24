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

A lead with no assigned product or activity cannot add an item. The editable
empty state of this week and of next week MUST then say to ask an admin for an
assignment.

#### Scenario: A lead without assignments opens an empty editable week

- **WHEN** a lead has no products and no activities and an editable week has no items
- **THEN** its empty state says to ask an admin to assign a product or activity
