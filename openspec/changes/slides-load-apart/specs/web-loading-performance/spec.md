## ADDED Requirements

### Requirement: Slides load apart from the report

The web app SHALL keep the slide decks out of the first JavaScript of the report pages and fetch the deck of the
reader's role once the report page is on screen.

#### Scenario: A reader opens a report and then Slides

- **WHEN** the deck has arrived and the reader switches to Slides
- **THEN** the deck shows without another request for its code

#### Scenario: A link opens Slides directly

- **WHEN** the deck has not arrived yet
- **THEN** the slide skeleton holds its place until the deck shows

#### Scenario: The deck does not arrive

- **WHEN** the deck fails to load and the reader opens Slides
- **THEN** the page, with the text typed on it, stays in place
- **AND** a retry asks for the deck again
