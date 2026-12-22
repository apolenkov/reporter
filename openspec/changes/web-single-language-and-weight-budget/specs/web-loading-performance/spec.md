## ADDED Requirements

### Requirement: The browser loads one interface language

The web app SHALL send a reader only the dictionary of the language in use, apart from the first-load JavaScript.

#### Scenario: A Russian reader opens a page

- **WHEN** the page loads with the Russian locale
- **THEN** the Russian dictionary is fetched and the English one is not

#### Scenario: The reader switches the language

- **WHEN** the reader chooses the other language
- **THEN** its dictionary is fetched and the page keeps what was typed

### Requirement: The production build enforces a page weight budget

The web build SHALL fail when a route's client JavaScript or a dictionary exceeds its budget, or when a
dictionary ships with a page or shares a chunk with the other one.

#### Scenario: A route outgrows the budget

- **WHEN** `next build` produces a route over the budget
- **THEN** the build fails and names the route and its size
