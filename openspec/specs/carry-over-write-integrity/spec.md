# carry-over-write-integrity Specification

## Purpose

Make concurrent carry-over executions converge on one race-safe write, and let carry-over results and section versions reflect only the rows the winning execution actually committed.

## Requirements

### Requirement: Concurrent carry-over executions resolve to one race-safe write

The carry-over write transaction MUST resolve two racing executions for the
same `(sourceReportId, targetReportId)` pair to a single race-safe write:
when the losing transaction's existence check finds a `CarryOverExecution`
row the winner already committed, it MUST return the winner's already-recorded
execution and records instead of attempting to insert records against an
execution id that was never committed. The write transaction MUST also
re-validate the exact current editable lifecycle tuple (including canonical
`periodState: 'open'`, matching report `status`/`periodStatus`, and
`archived: false`) immediately before writing, not only from a
check performed before the transaction opened, so a period that transitions
to `published` or `archived` in the window between that earlier check and
the transaction's write is rejected rather than written into. The transaction
MUST lock, re-read, check, and write only target sections whose authors are
present in the planned carry-over entries. Unrelated target sections, including
submitted sections, MUST neither block the carry-over nor be mutated.

#### Scenario: the losing transaction returns the winner's rows

- **WHEN** two carry-over executions for the same source and target report
  race, and the second transaction's existence check finds a
  `CarryOverExecution` row the first transaction already committed
- **THEN** the second transaction does not attempt to insert
  `CarryOverRecord` rows against its own uncommitted execution id
- **AND** it returns the first transaction's already-recorded execution and
  records

#### Scenario: a period that stops being editable mid-race is rejected

- **WHEN** a carry-over transaction re-reads the target report's
  `periodStatus`/`archived` immediately before writing, and the period has
  become `published` or `archived` since the pre-transaction editability check
- **THEN** the transaction aborts without writing any execution, record, or
  carried item/decision row
- **AND** the caller receives a conflict error rather than a partially written
  state

#### Scenario: a scheduled or contradictory lifecycle is rejected

- **GIVEN** the target report looks editable in a pre-transaction read, then
  an archive/unarchive or scheduler interleaving leaves legacy fields
  editable-looking while `periodState` is `scheduled` or the lifecycle tuple
  contradicts itself
- **WHEN** the carry-over transaction locks and re-reads the target report
- **THEN** it rejects the carry-over as a conflict and writes no execution,
  record, item, or decision

#### Scenario: an unrelated submitted target does not block a planned carry-over

- **GIVEN** the target report has one planned author section and another
  submitted section for an author absent from the carry-over plan
- **WHEN** automatic or manual carry-over executes
- **THEN** the planned author's eligible rows are carried
- **AND** the unrelated submitted section remains unchanged and does not cause
  a conflict

#### Scenario: a submitted planned target still blocks

- **GIVEN** a target section belongs to an author present in the carry-over
  plan and is already `submitted`
- **WHEN** carry-over executes
- **THEN** the write is rejected with the canonical carry-over conflict
- **AND** no execution, record, or carried row is committed

### Requirement: Carry-over results and section versions reflect committed row writes

The carry-over write transaction MUST return a target section assembled from rows persisted for the winning execution. It MUST NOT merge caller-planned rows into a replay result after a committed execution is found. On a fresh execution, each matched target section MUST increment `ReportSection.version` exactly once when at least one item or decision is actually inserted. The transaction MUST use database-reported insert counts: an empty or fully deduplicated write MUST leave the version unchanged. The fresh primary result MUST be re-read after row writes and expose the persisted identities and resulting version. Carried decisions MUST deduplicate by durable `stableId`, retaining the current target occurrence and its current resolved state.

#### Scenario: Concurrent loser returns only the winner's persisted target

- **GIVEN** a winning execution and carried rows already exist
- **WHEN** a racing loser reaches the transaction with different clone ids or additional planned rows
- **THEN** it returns the winner's execution and records with the current persisted primary target section
- **AND** it performs no carried-row insert or section-version update

#### Scenario: Actual inserts advance one section revision

- **WHEN** a fresh carry-over inserts one or more item or decision rows into a matched target section
- **THEN** that section's version increments exactly once
- **AND** the returned primary target section contains the persisted rows and incremented version

#### Scenario: Empty or deduplicated carry does not create a revision

- **WHEN** a fresh carry-over has no rows to insert, or every attempted row is skipped as a duplicate
- **THEN** the matched section version remains unchanged

#### Scenario: Multi-section carry updates only changed sections

- **GIVEN** a fresh carry-over matches multiple target sections
- **WHEN** rows are actually inserted into only a subset of them
- **THEN** only that subset receives one version increment per section
- **AND** unrelated target sections remain unread and unmodified by the carry-over write

#### Scenario: A stale client cannot erase never-published carried rows

- **GIVEN** a client loaded target section version N before a fresh carry-over inserts never-published item or decision lineage
- **WHEN** the client attempts a complete section save with version N
- **THEN** the save is rejected by the existing section-version conflict
- **AND** the carried rows remain present
