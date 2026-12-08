## ADDED Requirements

### Requirement: Preserve committed reopen results

Once the reopen write has committed, a failed analytics cache invalidation SHALL be reported without rejecting the successful response.

#### Scenario: The cache is unavailable

- **WHEN** the repository reopens the period but invalidation rejects
- **THEN** the service reports the failure and returns the reopened period id, including when logging fails
