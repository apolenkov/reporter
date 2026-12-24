## MODIFIED Requirements

### Requirement: A shared confirmation reports the outcome of its action

This contract covers the confirmations that publish or reopen a period, archive a
period, revoke one submission, revoke all submissions, revoke from the lead form,
deactivate a user, archive a group, a product or an activity, and activate, restore
or discard an assistant prompt version. Every other host of the shared dialogs keeps its current
closing and error behavior, including the users delete confirmation governed by
`admin-dialog-focus-management`. A covered confirmation MUST stay open from the
confirmation until the server answers. While the request is in flight it MUST
show a pending label, reject every dismissal path and accept no second
confirmation. On success it MUST close. On failure it MUST stay open, show the
reason in an alert inside the dialog, rename the confirm action to Retry and make
Cancel available; the same failure MUST NOT also appear as a toast. When the
request is paused because the browser is offline, the dialog MUST say in a polite
status that there is no connection, that the action will run when it returns and
that it can no longer be cancelled in the dialog.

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
- **AND** that status says that the action can no longer be cancelled there
- **AND** when the connection returns the request is sent once and the status disappears

#### Scenario: Archiving a catalog record is refused

- **WHEN** an administrator confirms archiving a group, a product or an activity and the server refuses
- **THEN** the dialog still names the record and shows the reason of the refusal
- **AND** no toast repeats that reason
