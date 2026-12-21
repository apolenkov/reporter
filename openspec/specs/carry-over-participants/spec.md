# carry-over-participants Specification

## Purpose

Specify carry-over participant selection before lineage deduplication, zero-participant anchoring on draft targets and preservation of write-transaction race and version invariants.

## Requirements

### Requirement: Carry-over participants are selected before lineage deduplication

`CarryOverService.executeCarryOver` MUST validate author uniqueness across all matched `source ∩ target` sections before participant filtering. A matched author MUST be a participant when pre-dedupe source eligibility finds at least one carryable item or unresolved decision with an attached target parent, or when an existing `CarryOverExecution` has a `CarryOverRecord` for that author. If any prior record is unattributable, selection MUST fail closed to all target authors.

#### Scenario: A recorded target survives removal of its source section

- **GIVEN** a previous execution recorded a row in Alpha's target, and the unpublished source no longer contains Alpha's section
- **WHEN** the execution is replayed after Alpha submitted the target
- **THEN** the service MUST reject replay before writing, even if another author's source and draft still match

#### Scenario: Empty submitted section does not block another lead

- **GIVEN** Alpha and Beta both appear in `source ∩ target`, Alpha has zero eligible items and zero unresolved decisions with an attached target parent, Alpha's target section is `submitted`, and Beta's `draft` target section has eligible unfinished work
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** Alpha is excluded from participants and from `writeCarryOver`
- **AND** Beta's unfinished items and unresolved decisions are carried into Beta's target section while Alpha's submitted section remains unchanged

#### Scenario: Submitted section with an eligible item still blocks carry-over

- **GIVEN** Alpha's target section is `submitted` and Alpha's source section has at least one carryable item with an attached target parent (`next`, `current` with nonblank `nextStepText`, `current` `in_progress`, or unconfirmed carried `in_progress`) while Beta is `draft`
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** the call rejects with `CarryOverDomainError`
- **AND** no execution, record, carried row, or version change is written for Beta

#### Scenario: Submitted section with only an unresolved decision still blocks carry-over

- **GIVEN** Alpha's target section is `submitted` and Alpha's source section has zero carryable items but at least one unresolved decision (`resolvedAt: null`) with an attached target parent while Beta is `draft`
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** the call rejects with `CarryOverDomainError` without partial writes

#### Scenario: Fresh run rejects when eligible lineage already exists in a submitted target

- **GIVEN** no `CarryOverExecution` exists for `(sourceReportId, targetReportId)`, Alpha's source section has an eligible item with an attached target parent whose `stableId` already exists in Alpha's `submitted` target section, and Beta is `draft`
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** Alpha remains a participant before lineage deduplication and the call rejects with `CarryOverDomainError`

#### Scenario: Replay rejects when a previously carried author submitted

- **GIVEN** a prior `CarryOverExecution` carried rows into Alpha and Beta, and Alpha subsequently confirmed and submitted their target section while Beta stayed `draft`
- **WHEN** `CarryOverService.executeCarryOver` replays the same `(sourceReportId, targetReportId)` pair
- **THEN** Alpha remains a participant and the replay rejects with `CarryOverDomainError` instead of resolving the existing execution

#### Scenario: Replay stays fail-closed after parent detachment or source mutation

- **GIVEN** a prior `CarryOverExecution` recorded a `CarryOverRecord` for Alpha, after which Alpha's target parent was detached or the unpublished source item was marked `done`, and Alpha submitted their target section
- **WHEN** `CarryOverService.executeCarryOver` replays the same `(sourceReportId, targetReportId)` pair
- **THEN** Alpha remains a participant via `existingExecution.records` (or fail-closed fallback) and the replay rejects with `CarryOverDomainError`

#### Scenario: Duplicate source sections still fail with zero eligible rows

- **GIVEN** `sourceSections` contains two sections for the same `authorId` in `source ∩ target`, even when both hold zero eligible items or decisions
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** it rejects with `CarryOverDomainError` before participant filtering

### Requirement: Zero-participant carry-over anchors on draft targets or fails closed

When no matched author in non-empty `source ∩ target` is a participant, `CarryOverService.executeCarryOver` MUST select matched `draft` target sections as the non-empty anchor for `writeCarryOver` so a 0/0 `CarryOverExecution` commits without incrementing `ReportSection.version`. If every matched target section is `submitted`, it MUST reject with `CarryOverDomainError` and MUST NOT pass an empty target list to `writeCarryOver`.

#### Scenario: Zero-participant run with a draft anchor records an empty execution

- **GIVEN** all matched authors in `source ∩ target` have zero eligible items and zero unresolved decisions, and at least one matched target section is `draft`
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** `writeCarryOver` receives the matched `draft` anchor section(s)
- **AND** it records a 0/0 `CarryOverExecution` with zero records and leaves `ReportSection.version` unchanged

#### Scenario: Zero-participant run where every matched target is submitted fails closed

- **GIVEN** all matched authors in `source ∩ target` have zero eligible items and zero unresolved decisions, and every matched target section is `submitted`
- **WHEN** `CarryOverService.executeCarryOver` runs
- **THEN** it rejects with `CarryOverDomainError` (not `ReportSectionNotFoundError`) and writes no execution

### Requirement: Participant selection preserves write-transaction race and version invariants

`writeCarryOver` MUST keep its existing lock, period-editability, submitted-before-replay, row-insert, and `ReportSection.version` behavior on the selected target sections. A selected participant submitting before the `FOR UPDATE` lock MUST abort with `CarryOverConflictError` and zero writes, and only target sections with actual inserted rows MUST increment `ReportSection.version` once.

#### Scenario: Participant submitting mid-race aborts with conflict and zero writes

- **GIVEN** non-participant submitted Alpha is excluded and participant Beta was `draft` at pre-check, then Beta transitions to `submitted` before `writeCarryOver` acquires the `FOR UPDATE` lock
- **WHEN** `writeCarryOver` locks Beta's target section
- **THEN** it rejects with `CarryOverConflictError` ahead of replay lookup
- **AND** no execution, record, item, decision, or `ReportSection.version` update is written

#### Scenario: Concurrent winner with a submitted affected participant aborts with conflict

- **GIVEN** a caller planned from `existingExecution = null`, a concurrent winner committed a `CarryOverExecution` carrying Alpha and Beta, Alpha's source work became ineligible and Alpha confirmed and submitted their target section while Beta remained `draft`, and the loser enters `writeCarryOver` or dedupe-race resolution locking only Beta
- **WHEN** the concurrent winner's execution is discovered with records not proven to reside in `draft` sections while another target section is `submitted`
- **THEN** resolution MUST reject with `CarryOverConflictError` and zero writes instead of returning success
- **AND** a normal replay that already loaded the existing execution (or a concurrent winner whose records all live in `draft` sections, including drafts outside the original lock set) MUST still resolve to the canonical execution without conflict

#### Scenario: Only sections with actual carried inserts increment version

- **GIVEN** `writeCarryOver` executes on selected target sections where Beta receives carried items or unresolved decisions and another section receives zero inserts
- **WHEN** the transaction commits
- **THEN** only Beta increments `ReportSection.version` once and non-participant submitted sections are neither locked nor updated

#### Scenario: The winner has no surviving target row in a draft-only report

- **GIVEN** a winning execution recorded a target row that no longer exists and no section in the target report is submitted
- **WHEN** a concurrent loser resolves that execution
- **THEN** the loser MUST return the persisted execution and its records with an existing draft from the winning report, without inserting the caller's rows
- **AND** an untraceable row in a report with a submitted section MUST still block concurrent resolution

#### Scenario: Both the original section and the transferred item disappear

- **GIVEN** a previous transfer to Alpha and Beta, followed by deletion of the Alpha source section and its transferred target item
- **WHEN** Alpha submits the target section and Beta retries the transfer
- **THEN** replay MUST reject without writing, even though only Beta still has a matching source section
