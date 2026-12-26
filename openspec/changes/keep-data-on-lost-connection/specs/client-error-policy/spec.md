## ADDED Requirements

### Requirement: A failed refresh keeps the loaded data

When a repeated load of the head dashboard, a report, the trends page or an Admin tab fails, the page MUST keep the data it
already shows, MUST say once when that data was loaded and MUST offer to repeat the request. The notice MUST
disappear after a successful repeat. The page MUST NOT lose typed text or the chosen tab. The load time MUST be
on the organization's clock with its zone label: the time alone when it falls on today's date in that zone, the
date and time otherwise. The browser's time zone MUST NOT change the text. A report MUST NOT be published
from data that could not be refreshed.

#### Scenario: The connection is lost on an open report

- **WHEN** a report is open and its refresh fails
- **THEN** the report stays on screen with a notice of the time it was loaded and a Retry button

#### Scenario: Publishing waits for fresh data

- **WHEN** the refresh of an open report or of its slides fails
- **THEN** publishing is disabled with the advice to refresh the data first and a Retry button beside it
- **AND** it becomes available again after a successful repeat

#### Scenario: A lead form refresh fails

- **WHEN** the lead form is open with typed changes and its refresh fails
- **THEN** the loaded form and the typed changes stay on screen with one notice of the oldest failed read and a Retry button
- **AND** no error block or notification replaces the form

#### Scenario: A slide deck refresh fails

- **WHEN** a head or lead slide deck is open and its refresh fails
- **THEN** the loaded slides stay on screen with a notice of the time they were loaded and a Retry button
- **AND** no error block replaces the deck

#### Scenario: The active periods refresh fails

- **WHEN** the active periods list is open and its refresh fails
- **THEN** the loaded periods stay on screen with a notice of the time they were loaded and a Retry button
- **AND** no error block replaces the list

#### Scenario: The report history refresh fails

- **WHEN** the whole report history is loaded and its refresh fails
- **THEN** the list stays with a notice of the time it was loaded and a Retry button
- **AND** it does not call the list incomplete

#### Scenario: The kept drafts refresh fails

- **WHEN** the kept drafts are open and their refresh fails
- **THEN** the drafts stay on screen with the same notice and no error block replaces them

#### Scenario: The organization name refresh fails

- **WHEN** an Admin has typed a new organization name and the refresh of that tab fails
- **THEN** the form and the typed name stay on screen with the same notice

#### Scenario: The co-authors' records cannot be refreshed

- **WHEN** a Reporter reads everyone's records in the lead form and only the co-authors' read fails
- **THEN** the form shows one notice with a Retry button, or one error block when those records never loaded
- **AND** no notification repeats it

#### Scenario: The data was loaded before midnight of the organization

- **WHEN** the organization's date has changed since the load while the UTC date has not
- **THEN** the notice shows the date of the load together with the time and the zone label

### Requirement: A failed first load has one message

When a page or a panel has no data to show, its error block MUST replace the content and MUST offer a retry.
A notification MUST NOT repeat the same failure. The failure MUST still be logged once.

#### Scenario: A report cannot be loaded

- **WHEN** the first load of a report fails with a server error
- **THEN** the page shows one error block with a retry and no notification

#### Scenario: Slides cannot be loaded for the first time

- **WHEN** the first load of a slide deck fails
- **THEN** the deck shows one error block with a Retry button and no notification

### Requirement: An unreachable server is named in plain words

A request without an answer, or with an answer that is not JSON, MUST be reported as a temporarily unavailable
server with advice to try again in a minute, in the reader's language. The notice replaces
any advice the action text gives on its own, so the reader gets one advice, not two. The text of the
browser or of the parser MUST NOT appear.

#### Scenario: A proxy answers with an HTML page

- **WHEN** saving fails because a proxy answered 503 with a page instead of JSON
- **THEN** the message names the action and says that the server is temporarily unavailable
- **AND** it does not contain "Unexpected token"
