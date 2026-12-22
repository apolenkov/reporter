## MODIFIED Requirements

### Requirement: Revoke failure copy uses the shared mutation formatter

A failed revoke mutation MUST format its error through the shared mutation
error formatter with the action-specific "Revoke failed" fallback: recognized
bare transport or raw validation messages MUST be replaced by the action
copy, while curated domain or conflict messages MUST pass through unchanged.
The formatted reason MUST be shown in the revoke confirmation and MUST NOT also
appear as a toast. The activation guard, success copy and invalidation behavior
MUST remain as specified.

#### Scenario: A recognized transport failure reaches the revoke handler

- **WHEN** the current activation's revoke rejects with a bare transport error
- **THEN** the revoke confirmation names the action's failure copy
- **AND** the raw transport message is not shown

#### Scenario: A curated domain failure reaches the revoke handler

- **WHEN** the current activation's revoke rejects with a curated domain or
  conflict message
- **THEN** that message is shown unchanged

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
