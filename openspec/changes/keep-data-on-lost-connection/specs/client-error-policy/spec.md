## ADDED Requirements

### Requirement: A failed refresh keeps the loaded data

When a repeated load of the head dashboard, a report, the trends page or an Admin tab fails, the page MUST keep the data it
already shows, MUST say once when that data was loaded and MUST offer to repeat the request. The notice MUST
disappear after a successful repeat. The page MUST NOT lose typed text or the chosen tab.

#### Scenario: The connection is lost on an open report

- **WHEN** a report is open and its refresh fails
- **THEN** the report stays on screen with a notice of the time it was loaded and a Retry button

### Requirement: A failed first load has one message

When a page or a panel has no data to show, its error block MUST replace the content and MUST offer a retry.
A notification MUST NOT repeat the same failure. The failure MUST still be logged once.

#### Scenario: A report cannot be loaded

- **WHEN** the first load of a report fails with a server error
- **THEN** the page shows one error block with a retry and no notification

### Requirement: An unreachable server is named in plain words

A request without an answer, or with an answer that is not JSON, MUST be reported as a temporarily unavailable
server with advice to try again in a minute, in the reader's language. The notice replaces
any advice the action text gives on its own, so the reader gets one advice, not two. The text of the
browser or of the parser MUST NOT appear.

#### Scenario: A proxy answers with an HTML page

- **WHEN** saving fails because a proxy answered 503 with a page instead of JSON
- **THEN** the message names the action and says that the server is temporarily unavailable
- **AND** it does not contain "Unexpected token"
