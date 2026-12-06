# period-range-integrity Specification

## Purpose

Keeps period dates and ranges consistent: the current-period lookup selects only a live tuple, editable ranges cannot overlap under concurrency, one row exists per scheduling boundary, manual period dates follow the stored date contract, manual patches protect their audit before-values, and the deadline resolves a gap or fold wall-clock time by one rule.

## Requirements

### Requirement: At most one row per scheduling boundary across scheduled and open states

The database MUST NOT permit two rows sharing the same `(periodStart,
periodEnd)` boundary to both be in a live pre-published state
(`scheduled` or `open`) at once. The database exclusion constraint MUST reject
overlapping editable ranges at write time; no duplicate-reconciliation path is
required.

#### Scenario: Two concurrent creators cannot both persist a scheduled row for the same boundary

- **WHEN** two period-creation attempts race for the same
  `(periodStart, periodEnd)` boundary
- **THEN** at most one `scheduled` (or `open`) row for that boundary survives,
  because the database rejects the overlapping write

### Requirement: Current-period lookup selects only a coupled live tuple

The login-time and scheduler current-period factory MUST select an existing
report only when companion publication status is draft, archived is false, canonical state is
scheduled or open, and all lifecycle fields form a valid tuple for the requested
boundary. The factory MUST first return the exact live scheduling boundary when
one exists; when no exact boundary exists, it MUST return the single valid live
`scheduled` or `open` manual range containing the anchor date rather than
creating an overlapping canonical week. A live range that only partially
overlaps the canonical week and does not contain the anchor MUST still surface
the typed overlap error from the database write path. If a manual range commits
after both lookups but before canonical creation, the overlap-error recovery
MUST re-read the exact boundary and then the containing range before returning
the typed conflict.

#### Scenario: Archived draft occupies the requested boundary

- **WHEN** an archived row retains draft publication status and its dates contain the requested instant
- **THEN** current-period lookup excludes that row and finds or creates the valid live row

#### Scenario: Contradictory row occupies the requested boundary

- **WHEN** a row matches the date boundary but its canonical and companion lifecycle fields disagree
- **THEN** lookup fails with a typed integrity error and MUST NOT return or overwrite the row

#### Scenario: Manual range contains the login anchor

- **WHEN** no exact scheduler boundary exists and one valid live manual range
  contains the anchor date
- **THEN** the factory returns that range without creating a new report

#### Scenario: Manual range wins during canonical creation

- **WHEN** both initial lookups find no row, a live manual range containing the
  anchor commits, and canonical creation then hits the named overlap constraint
- **THEN** recovery re-reads the exact boundary and containing range
- **AND** the factory returns the committed manual range without creating a
  second report

#### Scenario: Partial overlap does not contain the anchor

- **WHEN** no exact boundary exists and a live manual range overlaps the
  canonical week but ends before the anchor date
- **THEN** canonical creation fails with the typed period-overlap error

#### Scenario: Valid scheduled or open row exists

- **WHEN** exactly one complete live tuple matches the requested boundary
- **THEN** the factory returns that row without creating a duplicate

#### Scenario: A valid reopened publication matches the boundary

- **WHEN** a schema-valid reopened publication matches the exact or containing lookup range
- **THEN** it is excluded from draft current-period lookup
- **AND** invalid tuples still fail integrity validation and named overlap conflicts retain their current policy

### Requirement: Arbitrary editable period ranges cannot overlap under concurrency

The period-admin create and update tRPC paths MUST serialize the overlap
decision so that two distinct editable `scheduled` or `open` date ranges that
overlap cannot both commit. Exact-boundary uniqueness alone MUST NOT establish
this invariant. Published and archived rows MUST remain outside the database
range constraint because legitimate republish history can share a period
envelope; their date envelopes remain frozen until the lifecycle is made
editable again. A manual envelope update MUST re-check the lifecycle tuple while
holding the report row lock and MUST reject a date/deadline edit whose expected
state is stale; `weekLabel`-only edits remain allowed for published and archived
rows.

#### Scenario: Concurrent overlapping creates

- **WHEN** two authorized requests concurrently create different but
  overlapping period ranges
- **THEN** at most one range commits
- **AND** the losing request returns the canonical typed overlap conflict
  without report or reminder side effects

#### Scenario: Lifecycle transition wins before a manual envelope update

- **GIVEN** a manual PATCH read an editable period and requested a date or
  deadline change
- **WHEN** publish or archive commits before the PATCH acquires its transaction
  lock
- **THEN** the PATCH returns the typed stale-state conflict
- **AND** the period's date envelope remains unchanged
- **AND** a `weekLabel`-only PATCH remains allowed after the transition

#### Scenario: Non-overlapping ranges race

- **WHEN** two authorized requests concurrently create non-overlapping period
  ranges
- **THEN** both may commit independently

#### Scenario: Published or archived envelope remains frozen in the editor

- **WHEN** the administrator edits a published or archived period
- **THEN** date/deadline controls retain their values and remain disabled with an explanation, while label editing and submission remain available
- **AND** a label submission preserves the exact original date instants and nullable deadline instead of roundtripping through date/time inputs

### Requirement: Manual Report period dates follow the stored date contract

Manual period create/update tRPC inputs MUST use the same Report date admission as persisted/result period dates: UTC year 2000 or later. Optional date omission and update deadline null MUST retain their existing meaning; invalid dates MUST be rejected before persistence.

#### Scenario: Manual request uses a pre-2000 date

- **WHEN** create or update supplies a period start, end or deadline whose UTC year is before 2000
- **THEN** input validation rejects that field before a write

#### Scenario: Existing valid and nullable inputs remain valid

- **WHEN** manual input supplies 2000-01-01 or later, omits optional fields, or clears update deadline with null
- **THEN** its existing date/coercion and omission/null semantics remain valid

### Requirement: Manual period patches protect their audit before-values

`admin.updatePeriodManual` MUST compare changed fields with their expected
before-values under the Report row lock. A range edit MUST also compare both
range boundaries used by validation. A mismatch MUST return the typed stale-state
conflict without a write, reminder reconciliation or success audit. Independent
deadline and weekLabel edits MUST preserve both changes and accurate audit diffs.

#### Scenario: A concurrent writer changes the same field

- **GIVEN** a manual PATCH has read the period and calculated its diff
- **WHEN** another writer commits a different value for a changed field before
  the PATCH acquires the Report lock
- **THEN** the stale PATCH fails with the typed stale-state conflict
- **AND** the committed value remains intact without a stale success audit

#### Scenario: Independent deadline and label changes

- **GIVEN** a deadline PATCH read the period before a weekLabel PATCH committed
- **WHEN** the deadline PATCH acquires the Report lock
- **THEN** both independent changes remain persisted
- **AND** the deadline diff contains its actual committed before-value

#### Scenario: A range precheck becomes stale

- **GIVEN** a manual PATCH validates a new periodStart against the current periodEnd
- **WHEN** another writer changes periodEnd before the PATCH acquires the Report lock
- **THEN** the stale PATCH fails with the typed stale-state conflict
- **AND** it cannot persist a combined range that its precheck did not validate

### Requirement: The period deadline resolves a gap or fold wall-clock time by one explicit rule

`computeDeadline` SHALL apply the configured deadline time (hour and minute) as a wall-clock time in the schedule's timezone on the deadline day. When that wall-clock time does not exist on that day (a spring-forward gap) the deadline SHALL be the instant obtained by moving forward by the length of the gap. When it occurs twice (a fall-back overlap) the deadline SHALL be the earlier of the two instants. The result SHALL NOT depend on the clock time of the period start, which is discarded.

#### Scenario: A nonexistent wall-clock time moves forward

- **GIVEN** the timezone `America/New_York` and a deadline time of 02:30
- **WHEN** the deadline day is 2026-03-08 (02:00 jumps to 03:00)
- **THEN** the deadline is 03:30 local time (2026-03-08T07:30:00Z), for any period start time

#### Scenario: An ambiguous wall-clock time takes the earlier occurrence

- **GIVEN** the timezone `America/New_York` and a deadline time of 01:30
- **WHEN** the deadline day is 2026-11-01 (01:00–02:00 occurs twice)
- **THEN** the deadline is the first 01:30 (2026-11-01T05:30:00Z), for any period start time
