# admin-snapshot-reminder-restore Specification

## Purpose

Define how admin snapshot restore keeps reminder policies, rules, ownership and delivery state. The rest of the snapshot contract lives in admin-snapshot-restore.

## Requirements

### Requirement: Snapshot restore preserves reminder rule ownership

Admin recovery restore (`saveSnapshot`) MUST write each reminder rule's required
`reportId`, `policyId`, `version`, and immutable schedule basis (`deadline`,
`fireAt`, kind, and timezone) from the supplied snapshot, on both newly-created
and already-existing `ReminderRule` rows. Snapshot validation MUST reject a rule
whose report or policy is absent from the same snapshot before restore starts.
Versions for one report-policy pair MUST be contiguous from 1 through the latest
version, and every superseded version MUST be paused.
When an existing rule may be reparented, restore MUST first discover and lock
both its current source policy and snapshot target policy in canonical order,
then lock the rule and recheck that its current owner belongs to that locked
set. An ownership change to an unlocked policy MUST abort the restore.

#### Scenario: a snapshot import creates a policy-derived rule

- **WHEN** `saveSnapshot` restores a reminder rule that does not yet exist
  in the database, and the snapshot's `policyId` for that rule references a
  policy included in the same snapshot's `policies` array
- **THEN** the created `ReminderRule` row's `policyId` matches the snapshot
  value
- **AND** `getSnapshot` returns that same `policyId` for the rule

#### Scenario: a snapshot restore updates an unexecuted rule's policy linkage

- **WHEN** `saveSnapshot` restores a reminder rule that already exists in
  the database without executions and with a different `policyId` than the
  snapshot supplies
- **THEN** the stored `policyId` is updated to the snapshot's value

#### Scenario: an orphan rule is rejected fail-closed

- **WHEN** a snapshot rule has a missing, null, or cross-linked `reportId` or
  `policyId`
- **THEN** shared snapshot validation rejects it before any database write

#### Scenario: rule ownership changes while recovery acquires locks

- **GIVEN** recovery discovered a rule under policy P1 and intends to restore it
  under policy P2
- **WHEN** the rule resolves to an unowned lock policy P3 after policy locks
- **THEN** restore aborts instead of mutating the rule under an unlocked policy

### Requirement: Snapshot restore keeps policies and versioned rules coherent

An inactive policy MUST own only paused rules. For an active policy, every
superseded version MUST remain paused and only the latest version may be active.
For a live scheduled/open/reopened report, the latest rule's kind, timezone,
immutable deadline, and computed fire time MUST match the current report and
policy. Closed, archived, or deadline-less reports MUST have paused rules but
MAY retain historical schedule identity. Restore MUST reject a contradictory
snapshot before its write transaction. Inside that transaction, an inactive
restored policy MUST pause every retained rule, and an active policy MUST pause
every superseded or stale active retained rule, including rows omitted from the
additive payload. Restore MUST NOT reactivate historical versions.

#### Scenario: a historical version differs from the current policy

- **GIVEN** version 1 owns a sent deadline execution and is paused
- **AND** a report or policy edit produced matching active version 2
- **WHEN** both versions are exported and restored
- **THEN** version 1 retains its original immutable schedule identity
- **AND** version 2 remains the only version eligible to be active

#### Scenario: a version chain or latest live identity is incoherent

- **WHEN** versions have a gap, a superseded version is active, or the latest
  live rule does not match its report and policy schedule facts
- **THEN** snapshot validation rejects the contradiction before restore

#### Scenario: inactive policy restore omits an existing active rule

- **GIVEN** a live active rule references a policy present in the snapshot but
  that rule is omitted from the additive restore payload
- **WHEN** the policy is restored as inactive
- **THEN** the retained live rule becomes paused in the same transaction

#### Scenario: additive restore changes a report while retaining a target-only rule

- **GIVEN** a restored report has an existing reminder rule whose policy is not
  included in the additive snapshot payload
- **WHEN** restore changes the report deadline or lifecycle
- **THEN** restore locks that target policy before any rule mutation and pauses
  the retained rule when its schedule is no longer compatible with the
  restored report and policy
- **AND** the policy and rule reconciliation is atomic with the report restore

### Requirement: Snapshot restore preserves reminder delivery state

The admin snapshot MUST include every persisted `ReminderExecution` with its
identity, rule/report linkage, recipient, dedupe key, lifecycle status,
`sentAt`, error, exact validated `queuePayload`, and persistence
timestamps. Restore MUST upsert executions only after their rules and MUST
preserve `queued`, `sending`, `sent`, and `failed` without reclassifying them.
The queue payload MUST use `contractVersion: 1`; its kind, cycle, deadline, the
execution schedule and report, and the dedupe identity MUST agree with the
referenced immutable snapshot rule version. Those historical facts MUST NOT be
compared to a later mutable Report deadline or latest rule version. Missing or
cross-linked data MUST fail validation before the restore transaction. Additive
restore MUST be monotonic against live
delivery state: an older queued snapshot MUST NOT overwrite an existing
`sending`, `sent`, or `failed` execution. Existing execution identity, dedupe
ownership, creation timestamp, and validated payload are immutable during
restore; any conflict MUST abort the transaction. A rule with retained
executions MUST NOT change `reportId`, `policyId`, version, kind, deadline,
timezone, or `fireAt`, because those fields define every retained execution's
schedule, payload cycle, renderer data, and dedupe key.
`updatedAt` MUST be evaluated before status: older snapshot lifecycle data
never overwrites a newer live row, and equal timestamps with different status
or outcome fields MUST fail as an ambiguous conflict. A newer timestamp is not
authority to reverse delivery ownership: `sending`, `sent`, or `failed` MUST
never transition to queued during recovery; incompatible newer lifecycle data
MUST abort the restore.
Each execution status tuple MUST also be coherent: queued/sending rows carry no
outcome, sent rows require `sentAt` without an error, and failed rows require a
non-empty error without `sentAt`; malformed tuples MUST fail validation before
the restore transaction.

#### Scenario: sent execution survives recovery without duplicate delivery

- **GIVEN** a sent execution captured in an admin snapshot
- **WHEN** its rule and execution are restored into a fresh database state
- **THEN** the sent row keeps its id, dedupe key, status, payload, and timestamps
- **AND** the same reminder request deduplicates without enqueuing another job

#### Scenario: queued execution retains the exact renderer snapshot

- **GIVEN** a queued execution with a validated current-version renderer payload
- **WHEN** the admin snapshot is exported and restored
- **THEN** the restored row remains queued with byte-equivalent payload data
- **AND** its original created and updated timestamps are preserved for reaping

#### Scenario: invalid execution recovery is rejected

- **WHEN** an execution omits its payload, references a rule outside the
  snapshot, or contradicts its rule/report/dedupe identity
- **THEN** snapshot validation fails before the restore transaction starts

#### Scenario: stale queued recovery cannot reopen a live delivery

- **GIVEN** an old snapshot records an execution as queued
- **AND** the live row has advanced to `sending`, `sent`, or `failed`
- **WHEN** the old snapshot is restored
- **THEN** the live lifecycle, outcome, and updated timestamp are retained
- **AND** a sent execution remains deduplicated without another queue job

#### Scenario: live execution identity conflicts with recovery data

- **WHEN** a snapshot execution id or dedupe key resolves to a live row with a
  different rule, recipient, creation timestamp, or validated queue payload
- **THEN** restore fails with a conflict and writes none of the snapshot

#### Scenario: retained executions pin their rule delivery identity

- **GIVEN** a live reminder rule has one or more retained executions
- **WHEN** a snapshot tries to change that rule's owner, version, kind,
  deadline, timezone, or fire time
- **THEN** restore fails with a conflict before the rule is updated

#### Scenario: a sent execution survives a later report schedule edit

- **GIVEN** a sent execution references paused rule version 1 with deadline D1
- **AND** the current report and latest rule version 2 use deadline D2
- **WHEN** the admin snapshot is exported and restored
- **THEN** the execution payload, cycle, and schedule validate against version 1
- **AND** version 2 retains the current report and policy schedule identity

#### Scenario: An invalid reminder URL returns a validation issue

- **WHEN** admin snapshot validation receives a relative or malformed reminder execution sectionUrl
- **THEN** safe validation returns failure with the existing URL issue at that execution's queuePayload.sectionUrl
- **AND** recovery cross-reference validation does not throw a URL parsing exception
- **AND** valid absolute URLs and mismatched report-id suffixes retain their existing admission behavior

### Requirement: Mandatory reminder recovery dates reject null before coercion

Mandatory reminder fireAt, deadline, scheduledFor, createdAt and updatedAt MUST reject null before date coercion. Valid Date and ISO recovery inputs MUST retain their instants. Nullable sentAt MUST keep its existing lifecycle semantics; explicit epoch dates MUST NOT be rejected by this null guard.

#### Scenario: Invalid reminder persistence timestamp

- **WHEN** a coherent snapshot contains null execution createdAt or updatedAt
- **THEN** the shared snapshot rejects that field before any restore transaction

#### Scenario: Other required reminder date is null

- **WHEN** a rule fireAt/deadline or execution scheduledFor is null
- **THEN** the owning reminder schema rejects null before coercion

#### Scenario: Valid exported reminder dates round-trip

- **WHEN** recovery receives valid Date values or their ISO serialization
- **THEN** the parsed instants remain equal and nullable sentAt remains null
