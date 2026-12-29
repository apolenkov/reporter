## ADDED Requirements

### Requirement: Submit confirmation names every promoted status

When product, activity or own stage statuses are unset at submission, the submit confirmation MUST
name everything that would be marked On Track. It MUST NOT offer to set statuses by hand, and MUST
NOT describe a silent green status.

#### Scenario: A unit has no status

- **WHEN** the lead opens submit confirmation and a product, activity or own stage has no status
- **THEN** the list names each one that would be marked On Track
- **AND** no `Set statuses first` action is offered

## MODIFIED Requirements

### Requirement: Explain submission at the point of action

The secondary `What to fix` action MUST reveal a correction. The review tab MUST count all issues. A blocked submit button MUST say why it is unavailable. Only corrections unavailable in the open rows need a separate link. On a phone the completion action MUST remain reachable in a bar pinned to the bottom of the screen. Confirmation MUST list each status that would be set On Track, including product and stage names, and allow the Lead to cancel or explicitly accept promotion.

#### Scenario: A carried record needs confirmation

- **WHEN** the review shows a record with an inline correction
- **THEN** the record has no duplicate link and `What to fix` can focus the inline correction
- **AND** folding its card restores the link until the card opens again

#### Scenario: A Lead has unset statuses

- **WHEN** the Lead opens confirmation
- **THEN** all affected identities are listed and the Lead can cancel without submitting

## REMOVED Requirements

### Requirement: Submit confirmation prioritizes setting unset statuses

**Reason**: Nobody chooses a status by hand, so there is nothing to set first.

**Migration**: The confirmation still lists every status that submission marks On Track.
