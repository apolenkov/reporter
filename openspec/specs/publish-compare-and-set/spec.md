# publish-compare-and-set Specification

## Purpose

Publish reports through one guarded compare-and-set that classifies zero-row outcomes, snapshots a fresh transactional read, and centralizes post-publish side effects.

## Requirements

### Requirement: Single Shared Publish Compare-And-Set Helper

The manual-publish compare-and-set SHALL be implemented once, in the shared helper, and `PeriodPrismaRepository.publishPeriod` — the sole manual publish write path — MUST call it; no repository may carry its own inline copy of the manual guarded predicate or its zero-row classification. `PublicationPrismaRepository.saveAutoPublishedReport` deliberately does NOT call the helper: the scheduler path guards on a different, draft-keyed predicate (`status: "draft", archived: false`), and switching it onto the manual predicate would auto-publish a reopened period a head is actively editing.

#### Scenario: The manual publish path consumes the shared helper

- **GIVEN** the manual publish repository method (`publishPeriod`)
- **WHEN** its source is inspected
- **THEN** it obtains its transition outcome from the shared helper
- **AND** it does not re-declare the guarded predicate or the `count === 0` branch inline.

#### Scenario: The auto-publish predicate stays deliberately separate

- **WHEN** `saveAutoPublishedReport` is inspected
- **THEN** it guards on its own draft-keyed predicate and does not call the manual helper
- **AND** the divergence is documented at the helper's declaration

#### Scenario: Every publish write path has a production caller

- **WHEN** the publication repository's publish methods are enumerated
- **THEN** every one of them has a reachable production caller
- **AND** no second manual publish method or outcome type exists

### Requirement: Canonical Guarded Predicate

The service-read report that passed scope and lifecycle gates MUST be supplied
to the shared helper as the expected state. The helper SHALL apply one exact
predicate containing `id`, `periodStart`, `periodEnd`, and every field in the
current lifecycle tuple (`status`, `periodState`, `periodStatus`, `archived`,
`autoPublished`, `autoArchived`, `publishedAt`, `publishedById`, and
`reopenedAt`). The helper MUST reject an archived expectation and treat an
already-published expectation as the idempotent raced outcome before writing.
Binding `archived: false` and the complete authorized state closes both the
archive-versus-publish race and any other lifecycle or envelope change inside
the read-to-write window.

#### Scenario: Only a not-yet-published, non-archived period transitions

- **GIVEN** a report row
- **WHEN** the helper runs its guarded `updateMany`
- **THEN** the row is matched only if its complete lifecycle tuple and both
  reporting boundaries still equal the service-read expectation
- **AND** an already-published, archived, or otherwise changed row does not
  transition.

### Requirement: Zero-Row Disambiguation Into Raced, Archived, Or Stale

When the guarded write matches zero rows, the helper SHALL re-read
`archived` and `periodStatus`. An archived row MUST be reported as archived
even if its retained `periodStatus` is `published`; otherwise a now-published
row MUST be reported as an idempotent race. Any remaining mismatch MUST be
reported as a typed stale-state outcome. Every zero-row outcome writes nothing.

#### Scenario: Concurrent publish is reported as a race

- **GIVEN** two concurrent publishes that both clear the caller's fast-path
  already-published read
- **WHEN** the loser's guarded write matches zero rows and the re-read shows
  `periodStatus === "published"`
- **THEN** the helper reports the raced outcome and the caller treats it as an
  idempotent success without a second write.

#### Scenario: Archive inside the window fails closed

- **GIVEN** a period archived between the caller's read and the guarded write
- **WHEN** the guarded write matches zero rows and the re-read shows a
  non-published state
- **THEN** the helper reports the archived outcome and the caller does not
  publish.

#### Scenario: Another lifecycle field changes inside the window

- **GIVEN** the report passed the service's manual-publish gates
- **WHEN** its lifecycle tuple or period boundary changes before the guarded
  write without becoming archived or published
- **THEN** the helper reports the stale outcome
- **AND** the caller surfaces a conflict and emits no publish side effects.

### Requirement: Publish Gates Are Ordered Around The Already-Published Fast Return

`PeriodService.publishPeriod` SHALL order its pre-write gates so that the
archived denial runs BEFORE the already-published fast return, and the non-admin
active-period scope assert runs AFTER it. An archived period therefore fails
closed even when its `periodStatus` is already `published`, while a retry on an
already-published, non-archived period returns idempotent success without
consulting the active-period resolver. Denying that retry would report a scope
problem for a request that writes nothing and whose response echoes only the
caller's own `reportId`, on periods a head may already read.

#### Scenario: A retry on a no-longer-active published period stays an idempotent success

- **GIVEN** a non-admin head and an already-published, non-archived report that
  is NOT the active period
- **WHEN** the head publishes that report
- **THEN** the call returns idempotent success
- **AND** the active-period resolver is never consulted, so no scope denial is
  raised
- **AND** no guarded write and no post-publish side-effects run.

#### Scenario: An archived period is denied even when already published

- **GIVEN** an archived report whose `periodStatus` is already `published`
- **WHEN** it is published
- **THEN** the archived denial is raised and the already-published fast return
  is never reached
- **AND** no guarded write runs.

### Requirement: Injected Client Preserves Each Caller's Context And Snapshot Strategy

The helper SHALL accept the Prisma client (a transaction client or the base
client), the service-read expected lifecycle and reporting envelope, AND the
caller's full `data` field set as parameters, so the manual caller keeps its
transaction context and the helper remains independent of snapshot assembly.
The helper MUST apply that caller-supplied `data` inside the SINGLE guarded
`updateMany` statement and MUST NOT split any field out into a separate write.
`PeriodPrismaRepository.publishPeriod` runs the helper INSIDE a
`$transaction` and re-reads the written row through that same transaction
client before writing `publishedSnapshot`. The scheduler's
`PublicationPrismaRepository.saveAutoPublishedReport` is a separate, draft-keyed
compare-and-set path (`status: "draft", archived: false`); it does not call the
manual helper, but it likewise refreshes its snapshot inside its own transaction.
The snapshot re-read and write are each caller-owned second statements and do
not violate the helper's no-split rule, which governs only lifecycle `data`.

#### Scenario: Period repository runs the helper transactionally

- **GIVEN** `publishPeriod`
- **WHEN** it invokes the shared helper
- **THEN** the helper receives the transaction client and its guarded write and
  re-read execute inside that same `$transaction`, so the state write and the
  snapshot write remain atomic.

#### Scenario: The auto-publish repository keeps its own transaction

- **GIVEN** `PublicationPrismaRepository.saveAutoPublishedReport`
- **WHEN** it applies the auto-publish compare-and-set
- **THEN** its draft-keyed write and fresh snapshot re-read run through the same
  `$transaction` client, without invoking the manual helper, so the state write
  and snapshot write remain atomic.

### Requirement: Published Snapshot Is Built From A Fresh In-Transaction Re-Read

The immutable `publishedSnapshot` MUST be assembled from a report row re-read
INSIDE the same transaction as the guarded publish write, never from an
`AssembledReport` captured at an earlier, separate round-trip. This applies to
the manual `PeriodPrismaRepository.publishPeriod` path and the auto
`PublicationPrismaRepository.saveAutoPublishedReport` path. Each opens a
`$transaction`, uses its own guarded compare-and-set through the transaction
client, and — on a transitioning outcome — re-reads the row through that same
client to build the snapshot. A section edit committed by a lead between the
service's assemble-read and the publish write MUST therefore appear in the
frozen snapshot. The auto path keeps its own `status: "draft"` /
`archived: false` predicate and does NOT adopt the shared manual-publish helper;
only its snapshot's freshness and atomicity are shared.

The same publication-state projection MUST exclude incomplete risks and decisions before deriving statuses, aggregates and frozen record contents, and MUST freeze omission metadata from that state. Complete records in unsubmitted sections remain included. This exclusion does not change either publish path’s existing eligibility or predicates.

#### Scenario: A concurrent section-save lands in the frozen snapshot

- **GIVEN** the publish service has already read the assembled report
- **WHEN** a lead commits a section edit before the guarded publish write runs
- **THEN** the publish transaction re-reads the row inside the transaction
- **AND** the frozen `publishedSnapshot` written by that transaction contains the
  lead's edit, not the pre-edit state.

#### Scenario: The returned report matches the frozen snapshot

- **GIVEN** either publish repository path transitions a report to published
- **WHEN** it builds the `AssembledReport` it returns to the caller
- **THEN** that report is built from the SAME in-transaction re-read used to
  build the snapshot, so the frozen snapshot and the returned report are never a
  torn read.

#### Scenario: Auto-publish keeps its draft-scoped predicate

- **GIVEN** `PublicationPrismaRepository.saveAutoPublishedReport`
- **WHEN** the fresh-snapshot transaction is applied
- **THEN** its compare-and-set predicate remains `status: "draft"` /
  `archived: false`
- **AND** it still does not call the shared manual-publish helper.

#### Scenario: Mixed sections on manual or automatic publication

- **GIVEN** an otherwise eligible report contains a submitted section and an unsubmitted section with a complete decision and an incomplete blocked risk
- **WHEN** either manual or automatic publication transitions the report
- **THEN** the snapshot retains both sections and the complete decision, excludes the incomplete risk before deriving statuses and aggregates, and freezes its scoped omission count
- **AND** the incomplete risk does not impose a status floor

#### Scenario: Reopening and republishing recomputes the projection

- **GIVEN** a published snapshot with frozen omission metadata and an authorized reopening
- **WHEN** the period is edited and republished
- **THEN** the prior frozen representation is not mutated and the new snapshot reflects the new publication state and omission counts

### Requirement: Manual and automatic publish keep their distinct predicates

The shared manual helper MUST preserve the period-dual-state
single-transition-writer invariant and obtain the lifecycle field set from the
transition builder. The publish-atomicity integration test MUST cover this
contract. `saveAutoPublishedReport`, whose predicate is `status: "draft"`, is a
distinct compare-and-set and MUST remain outside the manual helper.

#### Scenario: Atomicity test gates the manual helper

- **GIVEN** the shared helper is used by the manual publish repository
- **WHEN** `period.publish-atomicity.integration.test.ts` runs against real
  Postgres
- **THEN** exactly one of two concurrent publishes transitions the row and
  rebuilds the snapshot.

#### Scenario: Auto-publish keeps its own compare-and-set

- **GIVEN** `PublicationPrismaRepository.saveAutoPublishedReport`
- **WHEN** it attempts an automatic publish
- **THEN** its `status: "draft"` predicate applies and it does not call the
  manual-publish helper.

### Requirement: Post-publish side-effects are emitted from one module

Post-publish side-effects (the telemetry pair and analytics-cache invalidation)
MUST be emitted through one shared module in the period application layer;
publish-capable services MUST NOT carry a private copy of the emission
discipline, and side-effects MUST fire only after a real state transition
(never on raced, archived, or skipped outcomes). The failure report of a failed
side effect is part of the same post-commit path: when that report throws, the
publish MUST still succeed and the independent side effect MUST still run.
Publish-time ingestion MUST NOT be required, invoked, or represented by a no-op
collaborator in the current contract.

#### Scenario: Manual and auto publish share the emission seam

- **WHEN** a head publishes via `period.publish` or the scheduler auto-publishes a candidate
- **THEN** both paths emit telemetry and invalidate the analytics cache through
  the same module
- **AND** a redundant or raced publish emits nothing

#### Scenario: Post-commit side-effect degradation never breaks publish

- **WHEN** telemetry or analytics-cache invalidation fails after a successful
  publish transition
- **THEN** the publish still succeeds
- **AND** the failed side effect is reported without preventing the independent
  side effect from running

#### Scenario: The failure report of a side effect throws

- **WHEN** a publish has committed and a post-commit side effect fails
- **AND** the callback that reports that failure throws
- **THEN** the publish still succeeds
- **AND** the report error does not reject the side-effect call
- **AND** the remaining side effect still runs

#### Scenario: Publishing has no ingestion dependency

- **WHEN** manual or automatic publishing runs
- **THEN** it succeeds without invoking an ingestion path

#### Scenario: Production composition has no ingestion dependency

- **WHEN** the API modules resolve under `NODE_ENV=production` with the required
  product configuration
- **THEN** manual and automatic publishing resolve without an ingestion queue,
  hook, or no-op adapter
- **AND** no publish path reads report-section identifiers solely for ingestion

### Requirement: There is exactly one manual publish entry point

The tRPC surface MUST expose exactly one manual publish mutation (`period.publish`); the system MUST NOT keep a second head-facing publish procedure without a product consumer.

#### Scenario: A head publishes from any surface

- **WHEN** any head UI surface triggers publishing
- **THEN** the request goes through `period.publish`
- **AND** no `review.publish` procedure exists on the router

### Requirement: Auto-publish outcomes distinguish no-write idempotency from a real write

`PublicationService.publishAuto` MUST report a `published: true` outcome that
lets its caller distinguish two cases: (a) the report was already
`status === "published"` when read, so no write occurred, versus (b) this
call performed the guarded write that transitioned the report to published.
`AutoPublisherScheduler.runOnce` MUST use that distinction to suppress its
audit log (`auditLogger.periodAutoPublish`), its info log line, and the
missing-sections count query on case (a), so a manual publish that races
ahead of the scheduler is never recorded as an auto-publish audit event.

#### Scenario: Idempotent already-published outcome is not audited

- **GIVEN** a report that is already `status === "published"` when
  `publishAuto` reads it (a manual publish won the race)
- **WHEN** `publishAuto` returns its idempotent outcome
- **THEN** the scheduler does not call `auditLogger.periodAutoPublish`
- **AND** the scheduler does not log an `auto-publish period=...` line
- **AND** the scheduler does not query the missing-sections count
- **AND** the report's id is excluded from the scheduler's `periodIds`.

#### Scenario: A real auto-publish write is still audited

- **GIVEN** a draft report whose deadline plus grace period has passed
- **WHEN** `publishAuto` performs the guarded compare-and-set write and it
  succeeds
- **THEN** the scheduler calls `auditLogger.periodAutoPublish` exactly once
  for that report
- **AND** the report's id appears in the scheduler's `periodIds`.

#### Scenario: The archived-after-selection branch emits no success effects

- **GIVEN** a period archived between candidate selection and the guarded
  write, so `publishAuto` returns `{ published: false }`
- **WHEN** the scheduler processes that outcome
- **THEN** it skips the audit, log, and missing-sections count.

### Requirement: Manual publish requires a submitted section

`PeriodPrismaRepository.publishPeriod` MUST, inside the publish transaction and
after the guarded publish compare-and-set, count the report's sections with
`status: "submitted"`. When the count is zero it MUST throw `PeriodAccessError`
so the whole transaction rolls back, leaving the period open. The check runs
before reminder-rule pausing and published-snapshot freezing. Automatic publish
keeps its own predicate and is not governed by this requirement.

#### Scenario: Publication with no submitted section is rejected

- **WHEN** a manual publish is attempted on a report with zero submitted sections
- **THEN** the call rejects with `PeriodAccessError`
- **AND** the report remains `open` with no published snapshot

### Requirement: Publication serializes complete projection with section writes

Both publication paths MUST serialize the source graph read, lifecycle CAS, snapshot, omission metadata and frozen projection replacement against section writes. A save committed before publication wins serialization MUST be reflected; a save after publication MUST fail its lifecycle gate. A repeatable-read snapshot taken before a waiting save finishes MUST NOT silently freeze stale child rows.

#### Scenario: Save commits while automatic publish waits

- **WHEN** a section save holds the shared write lane and automatic publication waits for it
- **THEN** automatic publication reads the committed section state after obtaining serialization, or aborts and retries the complete transaction with a fresh snapshot
- **AND** its frozen complete rows and omission counts describe that same state

#### Scenario: Publication wins before draft completion

- **WHEN** publication wins serialization before a request completing an incomplete draft
- **THEN** that publication excludes the row and records its omission, and the subsequent save fails without changing retained text
- **AND** author recovery remains available subject to its existing entitlement
