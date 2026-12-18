# period-reopen Specification

## Purpose

Keep a committed period reopen successful for the caller when post-commit side effects, such as analytics cache invalidation or its logging, fail, so a retry does not meet an already reopened period.

## Requirements

### Requirement: Preserve committed reopen results

Once the reopen write has committed, a failed analytics cache invalidation SHALL be reported without rejecting the successful response.

#### Scenario: The cache is unavailable

- **WHEN** the repository reopens the period but invalidation rejects
- **THEN** the service reports the failure and returns the reopened period id, including when logging fails
