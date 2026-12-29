## MODIFIED Requirements

### Requirement: A shared confirmation reports the outcome of its action

A covered confirmation MUST stay open and show a pending label until the server
answers. It MUST reject dismissal and duplicate confirmation while pending. It
MUST close on success. On failure it MUST stay open, show an alert with the
reason, offer Retry and Cancel and suppress the duplicate toast. Offline it MUST
announce the queued request in a polite status.

#### Scenario: The confirmation is covered

- **WHEN** a user publishes, reopens or archives a period, revokes one or all submissions or revokes from the lead form
- **OR** an administrator deactivates a user, archives a group, product or activity, or activates, restores or discards an assistant prompt version
- **OR** a developer resets training data
- **THEN** the shared confirmation reports the outcome as specified here

#### Scenario: Other confirmations

- **WHEN** a different action uses the shared dialog
- **THEN** its current closing and error behavior stays unchanged, including user deletion governed by `admin-dialog-focus-management`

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
