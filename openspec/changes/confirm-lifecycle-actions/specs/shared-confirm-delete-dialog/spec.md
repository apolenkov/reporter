## ADDED Requirements

### Requirement: A shared confirmation reports the outcome of its action

A shared confirmation whose host reports a request state MUST stay open from the
confirmation until the server answers. While the request is in flight it MUST
show a pending label, reject every dismissal path and accept no second
confirmation. On success it MUST close. On failure it MUST stay open, show the
reason in an alert inside the dialog, rename the confirm action to Retry and make
Cancel available; the same failure MUST NOT also appear as a toast. When the
request is paused because the browser is offline, the dialog MUST say in a polite
status that there is no connection and that the action will run when it returns.

#### Scenario: The request succeeds

- **WHEN** the host reports pending and then success
- **THEN** the dialog was visible with its pending label until success
- **AND** it closes and focus follows the existing restore rules

#### Scenario: The request fails and is retried

- **WHEN** the request fails
- **THEN** the dialog shows the reason and a Retry action
- **AND** activating Retry sends the request once more and clears the shown reason

#### Scenario: A failed action is abandoned

- **WHEN** the user cancels after a failure and opens the confirmation again
- **THEN** the previous reason is not shown

#### Scenario: The browser is offline

- **GIVEN** the browser is offline
- **WHEN** the user confirms
- **THEN** the dialog stays open with the waiting-for-connection status
- **AND** when the connection returns the request is sent once and the status disappears
