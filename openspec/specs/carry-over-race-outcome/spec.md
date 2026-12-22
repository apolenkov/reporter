# carry-over-race-outcome Specification

## Purpose

Specify how automatic carry-over classifies a publish race as an expected outcome without retrying.

## Requirements

### Requirement: Automatic carry-over treats a publish race as an expected outcome

When the carry-over write transaction rejects the write because a valid target period is no longer editable, the automatic carry-over path SHALL report an expected failed outcome, log it at info level and SHALL NOT retry it. Any other carry-over conflict, including a missing or inconsistent target, or unexpected fault SHALL keep its warning and its single retry. The manual carry-over path and the write transaction SHALL keep their behavior.

#### Scenario: The target is published while carry-over runs

- **GIVEN** automatic carry-over has materialized the target sections
- **WHEN** the write transaction rejects the write because the target period was published
- **THEN** the outcome is a failed outcome marked expected
- **AND** carry-over runs once and logs no warning

#### Scenario: Another conflict still retries

- **WHEN** automatic carry-over fails with a different carry-over conflict
- **THEN** the outcome is a failed outcome marked unexpected
- **AND** carry-over is retried once and each attempt logs a warning
