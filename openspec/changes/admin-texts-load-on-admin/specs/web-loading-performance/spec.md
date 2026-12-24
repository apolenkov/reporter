## ADDED Requirements

### Requirement: Administration texts load on the administration pages only

The web app SHALL keep the administration texts apart from the rest of the dictionary and send them only to a
reader on `/admin`.

#### Scenario: A lead or the head opens their page

- **WHEN** a page outside `/admin` loads
- **THEN** the administration texts are not fetched

#### Scenario: An administrator changes the language on /admin

- **WHEN** the reader chooses the other language on `/admin`
- **THEN** the page changes language once both chunks have arrived, without showing text keys

#### Scenario: The administration chunk does not arrive

- **WHEN** the chunk fails to load
- **THEN** the error screen offers a retry that asks for it again

## MODIFIED Requirements

### Requirement: The production build enforces a page weight budget

The web build SHALL fail when a route's client JavaScript or a dictionary chunk exceeds its budget, or when a
dictionary, or any single text of two or more words from it, ships with a page or shares a chunk with another
one. The administration chunk has a budget of its own. A one-word text MAY stay undetected, because code
legitimately contains such words.

#### Scenario: A route outgrows the budget

- **WHEN** `next build` produces a route over the budget
- **THEN** the build fails and names the route and its size
