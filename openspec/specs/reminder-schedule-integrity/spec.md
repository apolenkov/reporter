# reminder-schedule-integrity Specification

## Purpose

Define when reminder rules fire and how derived schedules stay consistent with policies and periods. Delivery guarantees live in reliable-reminder-delivery.

## Requirements

### Requirement: A cleared deadline silences the period's reminder automation

A period whose `deadline` was explicitly cleared has no reference point for
deadline-relative automation. The due-rule dispatch queries are the enforcing mechanism: rules
belonging to a deadline-less report MUST never be returned as due, even when
the rules materialized before the clear. New rules are never materialized for
a deadline-less period; deadline edits atomically reconcile the period and
pause any current rule that no longer has a schedule identity.
The submit deadline gate MUST treat a null deadline as an explicit skip —
`late` stays false, nothing throws, and the skip is logged with the report id
so a missing late stamp is always traceable.

#### Scenario: Materialized rules stop dispatching after a clear

- **GIVEN** an active deadline (or escalation) rule whose `fireAt` has passed
- **WHEN** the admin clears the report's deadline and the dispatch query runs
- **THEN** the query returns no due entry for that rule

#### Scenario: Submissions to a deadline-less period are never late

- **GIVEN** a period whose deadline was cleared, with any grace settings —
  including `allowLateSubmissions: false`
- **WHEN** a lead submits a section at any wall-clock time
- **THEN** the submit succeeds with `late: false`
- **AND** the skip is logged at info with the report id

### Requirement: Reminder creation is atomically limited to editable reports

Automated and manual dispatch MUST use the same complete editable-report
predicate: the report has a deadline, is not archived, has `periodState: open`,
and carries either the initial `{ status: draft, periodStatus: open }` tuple or
the reopened `{ status: published, periodStatus: reopened }` tuple. A manually
or automatically published report MUST NOT dispatch until it is reopened.
Immediately before creating or explicitly reviving an execution, the write path
MUST atomically lock and revalidate the active rule, its owning report, the rule
fire time, its exact owning policy, and this editable lifecycle. The policy MUST
still be active, and the rule MUST still be the current schedule derived from
that policy and the report. The persisted payload kind, deadline, and UTC cycle
date MUST equal the locked rule's immutable kind, deadline, and `fireAt` date.
Creation, failed-row revival, or deduplication MUST be one transaction outcome;
a due-query or pre-write rule lookup alone is not sufficient eligibility.

#### Scenario: Publication wins after due discovery

- **GIVEN** a worker read an active rule as due while its report was editable
- **WHEN** publication commits before the worker attempts execution creation
- **THEN** the atomic write guard creates no execution
- **AND** no reminder job or email is dispatched

#### Scenario: Reopening restores reminder eligibility

- **GIVEN** a published report whose rules were paused at publication
- **WHEN** the report enters the coherent reopened lifecycle tuple
- **THEN** the same transaction reconciles current policies and the persisted
  report deadline before automated or manual dispatch becomes eligible again

### Requirement: Execution schedule is the owning rule fire time

Every reminder-execution read model MUST derive `scheduledFor` from the owning
rule's `fireAt`. It MUST NOT substitute the execution row's `createdAt`, because
delivery can be requested or recovered after the scheduled instant.

#### Scenario: A late-created execution retains its original schedule

- **GIVEN** an execution whose `createdAt` differs from its rule's `fireAt`
- **WHEN** the execution is read by id or through a paginated list
- **THEN** both projections expose `scheduledFor` equal to `rule.fireAt`

### Requirement: Deadline content freezes the rule deadline

A deadline reminder's persisted payload MUST copy the owning
version's immutable `ReminderRule.deadline`. A live execution guard MUST prove
that this rule version still matches the current `Report.deadline` and active
policy before inserting or reviving an execution. Historical executions remain
valid after a later report deadline or policy edit because their rule version
is never rewritten. `ReminderRule.fireAt` remains the schedule and dedupe cycle
source. Email subject, preview, and body MUST NOT claim a fixed 24-hour offset
because reminder policies permit arbitrary offsets. The content MUST state the
exact frozen deadline or use neutral reminder wording.

Reminder policy admission MUST constrain signed `offsetMinutes` to the PostgreSQL INTEGER storage range before the admin save or snapshot restore consumer attempts persistence. This representation bound MUST preserve negative, zero and positive offsets; it adds no smaller business timing limit.

#### Scenario: A non-24-hour policy dispatches

- **GIVEN** a deadline rule whose `fireAt` is not 24 hours before the report
  deadline
- **WHEN** its execution and email are created
- **THEN** `scheduledFor` equals `rule.fireAt`
- **AND** `deadlineIso` equals the locked rule version's `deadline`, which was
  current for the report at execution creation
- **AND** no subject, preview, or body claims that 24 hours remain

#### Scenario: Signed storage boundaries remain valid

- **WHEN** a reminder policy supplies offsetMinutes of -2147483648 or 2147483647
- **THEN** shared policy validation accepts the offset
- **AND** negative, zero and positive integer offsets within that range remain valid

#### Scenario: An unrepresentable offset is rejected before persistence

- **WHEN** a reminder policy supplies offsetMinutes of -2147483649, 2147483648 or a noninteger
- **THEN** shared policy validation rejects it with an issue at offsetMinutes

### Requirement: Derived schedules reconcile atomically without rewriting history

Once a reminder rule has an execution, that version freezes `kind`, `timezone`,
`deadline`, and `fireAt`. After a deadline or policy edit, the writer MUST lock
policies in stable id order, then the affected reports, then reconcile derived
rules in the same transaction. A changed rule with no executions MAY be updated
in place. A changed rule with executions MUST be paused and replaced by the
next version; its executions and immutable payloads MUST NOT be rewritten.
Saving a new active policy MUST materialize rules for all current scheduled and
editable reports. Saving an inactive policy MUST pause all of its active rule
versions, including rules for scheduled reports.

Every lifecycle writer uses the same boundary: publication and archive
transitions pause active rules atomically; scheduled-to-open, reopen, and
unarchive-to-editable transitions reconcile against the persisted deadline and
current policies before commit. Current rule eligibility requires the complete
scheduled or editable lifecycle tuple rather than `periodState` alone.

#### Scenario: An executed schedule changes

- **GIVEN** a rule version has at least one execution
- **WHEN** its report deadline or owning policy schedule changes
- **THEN** the existing version is paused without changing its immutable facts
- **AND** the next version represents the current schedule

#### Scenario: A stale due payload crosses a policy edit

- **GIVEN** a due scan built payload A from rule schedule A
- **WHEN** a policy edit reconciles that rule to schedule B before execution
  creation
- **THEN** the locked creation guard rejects payload A
- **AND** neither an execution nor an email is created from stale facts

#### Scenario: A closed report changes lifecycle

- **GIVEN** an active rule for an editable report
- **WHEN** manual or automatic publication or archive commits
- **THEN** the same transaction pauses its active rule versions
- **AND** a later reopen or editable unarchive reconciles current policy and
  deadline facts before reactivating dispatch

### Requirement: Policy activation and derived rule status are atomic

Every reminder policy MUST use one supported kind/audience pair:
`deadline → lead-with-draft` or `escalation → head-of-late`. Shared input and
admin-recovery validation MUST reject the two cross-paired combinations, and
the canonical database CHECK MUST enforce the same current-only contract for
direct writes.

#### Scenario: a policy cross-pairs kind and audience

- **WHEN** a client or recovery payload supplies `deadline → head-of-late` or
  `escalation → lead-with-draft`
- **THEN** validation rejects the policy before its write transaction
- **AND** a direct database write is rejected by the canonical CHECK

Saving `ReminderPolicy.active` and cascading the corresponding active/paused
status to its derived rules MUST occur in one database transaction. A committed
inactive policy MUST never coexist with an active derived rule visible to due
queries or the execution-creation guard. Rule materialization MUST serialize on
each policy row with `SELECT ... FOR UPDATE`, then re-read and revalidate its
active flag and validity window before creating or updating a rule. Policy
writes and materialization therefore share the same row-lock boundary. Admin
recovery MUST use that same policy-first, derived-rules-second lock order.
Explicit schedule reconciliation MUST recheck the latest rule version only after
acquiring the policy and report locks, then reconcile it according to the
immutable version contract above. Missing-rule recovery MUST instead preserve
any existing rule version and create only absent policy-report pairs.

#### Scenario: Disable wins after due discovery

- **GIVEN** a scheduler read a rule as due
- **WHEN** policy disable commits before execution creation
- **THEN** the derived rule is already paused in the same commit
- **AND** no execution or email is created from the stale due result

#### Scenario: Derived-status cascade fails

- **WHEN** the policy row upsert succeeds inside the transaction but the rule
  status cascade fails
- **THEN** the entire policy save rolls back

#### Scenario: Disable wins after stale policy discovery

- **GIVEN** the applicator discovered an active policy before an administrator
  disabled it
- **WHEN** disable commits before the applicator obtains the policy lock
- **THEN** the locked re-read sees the inactive policy and skips materialization
- **AND** neither an existing paused rule nor a not-yet-created rule becomes
  active

#### Scenario: Restore creates a rule while repair waits for the policy lock

- **GIVEN** repair discovered an active policy before admin recovery committed
  its exact restored rule
- **WHEN** repair acquires the policy lock after recovery commits
- **THEN** its in-transaction existence check observes the restored rule
- **AND** repair skips it without changing status, schedule, or payload identity

### Requirement: Manual Remind identifies a sendable deadline rule

The weekly report read model MUST expose the exact active `deadline` rule id
that matches the report's current deadline and active policy. The manual Remind
mutation MUST accept that explicit rule id and revalidate it against the target
report. An active escalation rule alone MUST NOT enable the control, and the
server MUST NOT select an arbitrary active rule by report id.

#### Scenario: Only escalation is active

- **GIVEN** an editable report has an active escalation rule but no current
  active deadline rule
- **WHEN** the report UI and manual reminder capability are rendered
- **THEN** Remind is unavailable
- **AND** no dispatch lookup falls through to the escalation rule

#### Scenario: The UI submits a stale deadline rule id

- **GIVEN** the report read model exposed deadline rule A
- **WHEN** reconciliation replaces A before the user submits Remind
- **THEN** the mutation rejects A during server-side current-rule validation
- **AND** creates no execution or email

### Requirement: Cycle-date eligibility is independent of the SQL session timezone

The atomic reminder-execution write guard MUST compare the payload's UTC
`cycleDate` with the date portion stored in the UTC-authored
`ReminderRule.fireAt` timestamp. It MUST NOT convert that timestamp into a
session-zone-aware value before comparing the date. The result MUST be the same
under every supported PostgreSQL session timezone, while all other rule,
policy, report lifecycle, lock, and conflict predicates remain in force.

#### Scenario: Fire time is just after UTC midnight

- **GIVEN** an otherwise eligible rule whose `fireAt` is 00:30 UTC and whose
  payload carries that UTC calendar date
- **WHEN** execution creation runs under UTC, Europe/Moscow, or
  America/New_York as the PostgreSQL session timezone
- **THEN** the cycle-date predicate accepts the rule in every session
- **AND** execution creation remains subject to every other eligibility check

#### Scenario: Fire time is just before UTC midnight

- **GIVEN** an otherwise eligible rule whose `fireAt` is 23:30 UTC and whose
  payload carries that UTC calendar date
- **WHEN** execution creation runs under UTC, Europe/Moscow, or
  America/New_York as the PostgreSQL session timezone
- **THEN** the cycle-date predicate accepts the rule in every session
- **AND** execution creation remains subject to every other eligibility check

### Requirement: Missing reminder rules have an independent recovery schedule

Missing policy-derived rules MUST be eligible for an independent hourly recovery
pass across every unarchived scheduled/open/reopened report with a deadline,
including manually created or restored periods that no user visits. The pass
MUST run independently of automatic period creation and reminder dispatch. It
MUST traverse all pages of its bounded report set and continue after an
individual report fails. A failed report MUST remain eligible on a later pass.

Recovery MUST lock policies in stable order before the Report and re-read rule
existence, policy validity and the full live lifecycle under those locks. It
MUST preserve every existing rule version without updating its status, schedule,
or delivery identity. Only absent pairs with an applicable policy and a computed
fire time strictly later than a clock read after the existence query MAY create
a rule. Recovery MUST NOT backfill elapsed dispatches. Explicit policy, deadline
and lifecycle writers continue to reconcile schedule versions.

#### Scenario: a committed period loses its post-commit rule hook

- **GIVEN** period creation or admin recovery commits and its rule hook fails
- **WHEN** a later recovery pass processes that still-eligible report
- **THEN** it creates each still-future missing policy rule once
- **AND** existing versions and executions remain unchanged

#### Scenario: a failed report does not starve later pages

- **GIVEN** one report fails during recovery and more report pages remain
- **WHEN** the pass continues
- **THEN** later reports are still processed
- **AND** a later pass can retry the failed report

#### Scenario: the fire time passes while locks are awaited

- **GIVEN** a missing rule appeared future-due when the pass started
- **WHEN** its fire time is reached before locked recovery checks the clock
- **THEN** recovery creates no rule for that elapsed instant

#### Scenario: a historical deadline still has a future positive-offset rule

- **GIVEN** an editable report has a historical deadline and an applicable
  policy whose positive offset produces a future fire time
- **WHEN** hourly recovery processes the report
- **THEN** it may create that missing rule without requiring current-period access
