# A report's lifecycle is one governed field set

**Status:** accepted
**Date:** 2026-12-06
**Superseded-by:** None

## Context

A `Report` row describes one reporting period, and nine of its columns describe
where that period is in its life: `periodState`, `status`, `periodStatus`,
`archived`, `autoPublished`, `autoArchived`, `publishedAt`, `publishedById` and
`reopenedAt`. Each one serves a product query or a transition; `status`,
`archived` and `periodState` each have their own index with `periodStart`.

`periodState` (`scheduled`, `open`, `published`, `archived`) and `periodStatus`
(`open`, `published`, `reopened`) are separate on purpose. After a reopen the
period is editable again, so `periodState` is `open`, yet the row must still
say that it was published once, so `periodStatus` is `reopened`.

Several code paths write these columns: period creation and the scheduler that
opens a scheduled period, publication by the head and by the auto-publish
scheduler, reopen, archive by hand and by the auto-archiver, unarchive and
snapshot restore. A path that updated only the columns it cared about would
leave a row whose columns contradict each other.

## Decision

Only six combinations of `periodState`, `status`, `archived` and `periodStatus`
are legal, and the provenance columns must agree with them: a draft row has no
publication, publisher, reopen time or audit flag, a published row has a
publication time, a reopened row has a reopen time, and an auto-archived row is
archived. The SVG scheme below lists the six combinations. A PNG export is
available as [period-lifecycle.png](https://github.com/apolenkov/reporter/releases/download/task-1338-media/period-lifecycle.png).

![Period states and the six legal lifecycle-field combinations](../images/period-lifecycle.svg)

The rule is enforced in three places:

- two Postgres CHECK constraints: `Report_lifecycle_tuple_check`, added by the
  migration `20260930100000_report_lifecycle_check`, and
  `Report_auto_archived_state_check`, added by
  `20261012110000_report_autoarchive_flag_check`, which keeps an auto-archived
  row archived;
- the shared schema `currentPeriodLifecycleSchema` in `packages/shared`, which
  validates a row read at an API or persistence boundary, for example before
  unarchive writes;
- the builder `buildTransition(kind, ctx)` in
  `apps/api/src/modules/period/domain/period-transition.ts`.

Every writer takes its column set from that builder. It is pure: no clock and
no database, so timestamps and the acting user arrive in `ctx`. It returns a
branded `LifecycleWrite`, and the mapped type behind it means a new transition
kind without a builder does not compile. The ten kinds are `create`,
`schedule`, `open`, `publish`, `autoPublish`, `reopen`, `archive`,
`autoArchive`, `unarchive` and `restore`. A caller that moves an existing
period applies the result with a guarded `updateMany`. Creating or scheduling a
period inserts it with `report.create`, and snapshot restore writes it with
`report.update` or `report.create`.

Two transitions are asymmetric. Reopen sets `periodState` to `open` and
`periodStatus` to `reopened`, leaves `status` at `published` and clears
`autoPublished`. Unarchive needs a database read to choose the state to return
to (`published` when `status` is `published`, `scheduled` when the start day
is still ahead, otherwise `open`), so the caller derives it and passes it in.

## Alternatives

One enum for the whole lifecycle would have to merge "editable again" with
"published once". The schema keeps two machines so that reopen can be both.

Relying on the CHECK constraint alone rejects illegal combinations but not
stale writes: a writer holding an old read can still move a row between two
legal combinations. The guarded `updateMany` and the
[publish compare-and-set](../../openspec/specs/publish-compare-and-set/spec.md)
requirement cover that case.

Letting each service set the columns it needs is the shortest code, and the one
that allows a partial lifecycle update. The
[period-dual-state specification](../../openspec/specs/period-dual-state/spec.md)
forbids a committed row with only part of a lifecycle written.

## Consequences

A new state or transition touches four places: a migration that replaces the
CHECK constraints it affects, the list of legal combinations in the shared
schema, a builder for the new kind, and the README scheme.
`lifecycle-write-gate.test.ts` fails when production code in `apps/api/src`
sets a lifecycle column without the builder. `report-lifecycle-check.integration.test.ts` checks the
constraints on a real database with hand-written rows, so a new transition also
needs a database test of the row it writes.

A bug fix that changes one lifecycle column in isolation is rejected by the
constraint or by the schema. The change has to go through a transition.
