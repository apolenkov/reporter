## ADDED Requirements

### Requirement: The lead form revoke confirmation waits for its own activation

The revoke confirmation on `/lead/report/[reportId]` MUST follow the shared
confirmation outcome contract in `shared-confirm-delete-dialog` for the form
activation that opened it. A form activation that is no longer current MUST NOT
show, close or change a confirmation of the current one. The text MUST NOT
promise a notification, because no letter is sent.

#### Scenario: Revoke fails in the current activation

- **WHEN** the current activation's revoke fails
- **THEN** its confirmation stays open with the formatted reason and a Retry action

#### Scenario: Another report is opened while revoke is in flight

- **GIVEN** a revoke was confirmed on one report
- **WHEN** the user opens another report before the answer
- **THEN** the other report shows no confirmation from the first one, whatever the outcome
