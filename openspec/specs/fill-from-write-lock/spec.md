# fill-from-write-lock Specification

## Purpose

Prevent Fill From from mutating a report after publication wins a concurrent race.

## Requirements

### Requirement: Fill From locks the parent Report row before mutating target rows

`fillFromSection` MUST take a `SELECT ... FOR UPDATE` lock on the target
section's parent `Report` row, and MUST re-check that row's `periodStatus`
is `"open"` or `"reopened"`, as the first statement inside its transaction —
before the target section's version compare-and-set and before any
`deleteMany`/`createMany` on the target's `Item`/`Risk`/`Decision` rows. A
period whose locked `periodStatus` is `"published"` MUST cause the
transaction to reject the fill and write nothing, regardless of what the
service-level precheck observed earlier.

This closes the same class of race `saveSection` already closes: a publish
that commits between the service's `assertPeriodNotPublished` precheck and
`fillFromSection`'s transaction never advances `ReportSection.version`, so an
unlocked, unchecked transaction would let Fill From overwrite a now-frozen
published period's live rows. Published readers and search consume the frozen
snapshot, but lifecycle integrity still forbids a post-publication write from
silently diverging the live graph from that immutable document.

#### Scenario: A publish committing mid-race blocks the fill

- **GIVEN** a lead has started `fillFrom` against a target section whose
  report's `periodStatus` is `"open"` at the service-level precheck
- **AND** a publish of that report commits before `fillFromSection`'s
  transaction acquires its lock
- **WHEN** `fillFromSection`'s transaction runs
- **THEN** its locked re-read observes `periodStatus === "published"`
- **AND** the transaction rejects the fill with the existing "Cannot fill a
  section of a published report" error
- **AND** the target section's `Item`/`Risk`/`Decision` rows are left
  unchanged

#### Scenario: A published target is rejected even without a race

- **GIVEN** a target section whose report is already `"published"`
- **WHEN** `fillFromSection` is called against it directly
- **THEN** it rejects before the version CAS and performs zero writes

#### Scenario: An open or reopened target still fills normally

- **GIVEN** a target section whose report's `periodStatus` is `"open"` or
  `"reopened"`
- **WHEN** `fillFromSection` runs with no concurrent publish
- **THEN** the lock check passes, the version CAS proceeds, and the target's
  rows are replaced with the carryable rows from the source section

### Requirement: Fill From rechecks published lineage while holding the Report lock

After locking and validating the target section's parent Report, `fillFromSection` MUST resolve the target's current item and decision stable IDs against published lineage inside the same transaction. It MUST perform this check before the target section version compare-and-set and before deleting or creating child rows. Finding any published item or decision lineage MUST raise the existing typed `PUBLISHED_RECORD_LOCKED` denial and MUST write nothing.

#### Scenario: Publish and reopen finish after the service precheck

- **GIVEN** the service precheck found no published lineage for a target section
- **AND** publish and reopen commit before Fill From locks the target Report without changing the target section version
- **WHEN** Fill From acquires the Report lock and rechecks the target's current lineage
- **THEN** it observes the newly published item or decision identity
- **AND** it raises `PUBLISHED_RECORD_LOCKED` before the version compare-and-set or child deletion

#### Scenario: Reopened target has no published item or decision lineage

- **GIVEN** a target in a valid reopened lifecycle whose current item and decision identities have never been published
- **WHEN** Fill From performs its locked lineage recheck
- **THEN** the lineage check passes
- **AND** the existing version compare-and-set and replacement flow continue

### Requirement: Fill From excludes incomplete source records

Fill From MUST exclude incomplete source risks and decisions before constructing target rows. Complete-source carryability, item mapping, resolution metadata and fresh target identity semantics MUST remain unchanged. Source rows and snapshots MUST NOT be mutated. The entitled source author MUST receive a retained-draft notice and recovery link, not automatic draft copying.

#### Scenario: Mixed source retains complete Fill From behavior

- **GIVEN** an eligible source contains complete and incomplete Product risks and decisions, including a complete resolved decision
- **WHEN** Fill From replaces an eligible target
- **THEN** only complete carryable source rows are copied with fresh stableIds and the complete decision retains the existing resolvedAt mapping
- **AND** incomplete rows remain only in the source, unchanged, with an author-visible recovery notice and link
- **AND** the separate explicit recovery-copy flow resets resolution metadata and requires current target validation

#### Scenario: Product stages change and an Activity is removed

- **GIVEN** source Product stages have been reassigned and a source Activity is no longer attached to the target
- **WHEN** Fill From processes mixed complete and incomplete source records
- **THEN** incomplete Product and Activity records are excluded regardless of incidental mapper carryability
- **AND** complete Product behavior remains governed by existing Fill From rules and removed-Activity rows remain excluded
- **AND** recovery can read the author's retained text but explicit copy cannot reuse an ineligible Product stage or removed Activity

### Requirement: Fill From respects incomplete target deletion intent

Fill From MUST enforce the same explicit kind and stableId deletion intent at the expected target version as other replacement writers. Published-lineage and lifecycle checks remain stronger. Source exclusion MUST NOT be treated as authorization to delete an incomplete target row. Recovery notices MUST use the current-role own-source policy and MUST NOT disclose foreign retained counts or text.

#### Scenario: Incomplete target prevents silent replacement

- **WHEN** Fill From excludes incomplete source rows but would also replace an incomplete target row without explicit deletion intent
- **THEN** the entire replacement rejects before child clearing with target version, rows and comments unchanged
- **AND** the author must complete the target row or explicitly delete it before replacement can succeed

#### Scenario: Explicit target deletion does not copy a source draft

- **WHEN** an authorized author supplies valid deletion intent for an incomplete target at its current version and all other Fill From guards pass
- **THEN** replacement may remove that target identity but still excludes incomplete source rows
- **AND** copied complete records have new identities, source rows remain unchanged and no source comments are cloned
