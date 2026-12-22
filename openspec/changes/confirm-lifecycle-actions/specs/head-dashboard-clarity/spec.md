## ADDED Requirements

### Requirement: Dashboard revoke confirmations wait for the server

The per-lead Revoke and Revoke all confirmations MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog`. They MUST NOT
say that a lead will be notified, because no letter is sent.

#### Scenario: Revoking one submission fails

- **WHEN** the head confirms Revoke for a lead and the request fails
- **THEN** the dialog stays open with the reason and a Retry action
- **AND** the lead's row still shows the submission

#### Scenario: Revoke all is in flight

- **WHEN** the head confirms Revoke all and the server has not answered
- **THEN** the dialog shows a pending label and cannot be dismissed
